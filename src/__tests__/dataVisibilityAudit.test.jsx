// @vitest-environment jsdom
// Saved values that used to be blank or wrong on screen (data visibility audit, 2026-12-02).
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ItemDetailReportView from '../components/views/reports/ItemDetailReportView';
import PartyReportByItemReportView from '../components/views/reports/PartyReportByItemReportView';
import { expenseItemRows } from '../components/views/reports/ExpenseItemReportView';
import api from '../services/api';
import useDocumentsWithLines, { itemMovements, mergeWithLines, movementsByProduct } from '../utils/documentLines';
import { documentDiscount, documentTax, rateLabel, taxByRate } from '../utils/documentTax';
import { buildGstr1Json } from '../utils/gstr1Json';
import { buildItemProfitLoss } from '../utils/itemProfitLoss';
import itemsStorage from '../utils/itemsStorage';
import salesStorage, { mapBackendExpenseToFrontend, mapBackendPaymentOutToFrontend, mapBackendTransactionToFrontend } from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const tx = (over = {}) => ({
  id: 't1', type: 'SALE_INVOICE', prefix: 'INV-', number: 'INV-1', date: '2026-12-01', partyName: 'Asha Traders', partyId: 'p1',
  subtotal: 250, discountTotal: 50, taxableTotal: 200, cgstTotal: 0, sgstTotal: 0, igstTotal: 23, cessAmount: 2, total: 225,
  paidAmount: 100, balance: 125, status: 'PARTIAL', priceTaxType: 'With Tax', placeOfSupplyStateCode: '29',
  createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T11:00:00Z',
  lines: [
    { id: 'l1', itemId: 'i1', itemName: 'Soap', quantity: 2, rate: 50, taxRate: 18, taxableAmount: 100, igst: 18, discountAmount: 50, cessAmount: 2, lineTotal: 120 },
    { id: 'l2', itemId: 'i2', itemName: 'Rice', quantity: 1, rate: 100, taxRate: 5, taxableAmount: 100, igst: 5, lineTotal: 105 },
  ],
  ...over,
});
const doc = (over) => mapBackendTransactionToFrontend(tx(over));

afterEach(() => vi.restoreAllMocks());

describe('document mapper', () => {
  it('keeps the with-tax flag, cess, tax totals, dates and e-way bill number', () => {
    const d = doc({ eWayBillNumber: '1234' });
    expect(d.items[0].priceIncludesTax).toBe(true);
    expect(d.items[0].cess).toBe(2);
    expect(d).toMatchObject({ igst: 23, cgst: 0, sgst: 0, cess: 2, createdAt: '2026-12-01T10:00:00Z', ewayBillNo: '1234' });
    expect(doc({ priceTaxType: 'Without Tax' }).items[0].priceIncludesTax).toBe(false);
  });

  it('shows the advance of an order, and none on an invoice', () => {
    expect(doc({ type: 'SALE_ORDER' }).advance).toBe(100);
    expect(doc().advance).toBeUndefined();
  });

  it('shows an expense date in the app format and the unused part of a payment', () => {
    expect(mapBackendExpenseToFrontend({ id: 'e1', date: '2026-12-01', amount: 10 }).date).toBe('01/12/2026');
    const p = mapBackendPaymentOutToFrontend({ id: 'p', amount: 100, date: '2026-12-01', allocations: [{ amount: 60 }] });
    expect(p.unusedAmount).toBe(40);
  });
});

describe('GST amounts come from the stored values', () => {
  it('interstate tax stays IGST, the taxable value is after discount, each rate is separate', () => {
    expect(documentTax(doc())).toMatchObject({ taxable: 200, igst: 23, cgst: 0, sgst: 0, cess: 2, tax: 23, total: 225 });
    expect(taxByRate(doc()).map((g) => [g.rate, g.taxable, g.igst])).toEqual([[18, 100, 18], [5, 100, 5]]);
    expect(rateLabel(doc())).toBe('5%, 18%');
    expect(documentDiscount(doc())).toBe(50);
  });

  it('never invents 18% for a document without tax, and handles empty values', () => {
    expect(rateLabel({ total: 100, taxableTotal: 100 })).toBe('0%');
    expect(documentTax(null)).toEqual({ taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, tax: 0, total: 0 });
    expect(documentTax({ total: 118, totalTax: 18 })).toMatchObject({ taxable: 100, cgst: 9, sgst: 9, igst: 0 });
  });
});

describe('GSTR-1 JSON', () => {
  const build = (over = {}) => buildGstr1Json({ gstin: '33AAAAA0000A1Z5', period: '122026', invoices: [doc()], returns: [], gstinOf: () => '', ...over });

  it('holds the real invoices and no sample data', () => {
    const json = build();
    expect(json.gstin).toBe('33AAAAA0000A1Z5');
    expect(json.b2b).toBeUndefined();
    expect(json.b2cs).toHaveLength(2);
    expect(json.b2cs[0]).toMatchObject({ sply_ty: 'INTER', pos: '29', rt: 18, txval: 100, iamt: 18, csamt: 2 });
    expect(JSON.stringify(json)).not.toMatch(/AABCT3518Q|AAACB1234D/);
  });

  it('lists registered buyers under B2B, leaves out cancelled invoices and nets returns', () => {
    const b2b = build({ gstinOf: () => '29BBBBB0000B1Z5' }).b2b;
    expect(b2b[0].inv[0]).toMatchObject({ inum: 'INV-1', idt: '01-12-2026', val: 225, pos: '29' });
    expect(b2b[0].inv[0].itms).toHaveLength(2);
    expect(build({ invoices: [doc({ status: 'CANCELLED' })] }).b2cs).toBeUndefined();
    expect(build({ returns: [doc({ id: 'r', type: 'SALE_RETURN' })] }).b2cs[0].txval).toBe(0);
  });

  it('refuses a firm without a GSTIN', () => {
    expect(() => build({ gstin: '' })).toThrow(/GSTIN/);
  });
});

describe('item lines for reports', () => {
  it('the copy with lines wins over the list row, and nothing is lost', () => {
    const merged = mergeWithLines([{ id: 't1', items: [], note: 'kept' }, { id: 'x' }], [doc(), doc({ id: 't2' })]);
    expect(merged.map((d) => d.id)).toEqual(['t1', 'x', 't2']);
    expect(merged[0].items).toHaveLength(2);
    expect(merged[0].note).toBe('kept');
  });

  it('asks the server for lines and shows them', async () => {
    const list = vi.spyOn(api.sales, 'listInvoices').mockResolvedValue([tx()]);
    let seen;
    function Probe() {
      seen = useDocumentsWithLines(['invoices']).invoices;
      return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Probe />));
    await act(async () => {});
    expect(list.mock.calls[0][0]).toMatchObject({ includeLines: true });
    expect(seen.find((d) => d.id === 't1').items).toHaveLength(2);
    await act(async () => root.unmount());
  });

  it('category sales and item profit are worked out from the lines', () => {
    const movements = itemMovements({ invoices: [doc(), doc({ id: 'c', status: 'CANCELLED' })] });
    expect(movements).toHaveLength(2);
    expect(movementsByProduct(movements)({ id: 'i1', name: 'Soap' })[0]).toMatchObject({ qty: 2, taxable: 100, discount: 50, party: 'Asha Traders' });

    const [soap] = buildItemProfitLoss([{ id: 'i1', name: 'Soap', purchasePrice: 30, currentStock: 8 }], movements, '01/12/2026', '31/12/2026');
    // 100 before tax earned; stock went from 10 to 8 at 30 each.
    expect(soap).toMatchObject({ sale: 120, taxPayable: 18, openingStock: 300, closingStock: 240 });
    expect(soap.netProfitLoss).toBe(42);
  });

  it('expense items list every line, and an expense without lines once', () => {
    const rows = expenseItemRows([
      { id: 'e1', categoryName: 'Office', date: '01/12/2026', items: [{ item: 'Pen', qty: '2', priceUnit: '5', amount: 10 }] },
      { id: 'e2', categoryName: 'Rent', date: '01/12/2026', total: 500, items: [] },
    ]);
    expect(rows.map((r) => [r.expenseItem, r.quantity, r.unitPrice, r.amount])).toEqual([['Pen', 2, 5, 10], ['Rent', 1, 500, 500]]);
  });

  it('Item Detail shows the stock ledger of the chosen item', async () => {
    const today = new Date().toISOString().slice(0, 10);
    vi.spyOn(itemsStorage, 'getProducts').mockReturnValue([{ id: 'i1', name: 'Soap', currentStock: 8 }]);
    vi.spyOn(api.items, 'getStockHistory').mockResolvedValue([{ id: 'm1', date: today, quantityChange: -2 }]);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<ItemDetailReportView />));
    const input = Array.from(container.querySelectorAll('input[type="text"]')).find((i) => i.value === '' && !i.readOnly && i.closest('.relative'));
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Soap');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    for (let i = 0; i < 3; i += 1) await act(async () => {});
    expect(api.items.getStockHistory).toHaveBeenCalledWith('i1');
    expect(container.querySelector('tbody').textContent).toContain('-2');
    expect(container.querySelector('tbody').textContent).toContain('8');
    await act(async () => root.unmount());
    container.remove();
  });

  it('PartyReportByItemReportView waits for includeLines instead of showing fake Invoice Total while loading', async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    vi.spyOn(salesStorage, 'getSaleInvoices').mockReturnValue([
      { id: 'inv-1', invoiceNo: 'INV-1', date: todayIso, party: 'Guna', total: 270, items: [] },
    ]);
    vi.spyOn(salesStorage, 'getPurchaseBills').mockReturnValue([
      { id: 'bill-1', billNo: 'BILL-1', date: todayIso, party: 'Guna', total: 40, items: [] },
    ]);

    let resolveInvoices;
    vi.spyOn(api.sales, 'listInvoices').mockImplementation(
      () => new Promise((r) => { resolveInvoices = r; })
    );
    vi.spyOn(api.purchases, 'listBills').mockResolvedValue([
      {
        id: 'bill-1',
        type: 'PURCHASE_BILL',
        number: 'BILL-1',
        date: todayIso,
        partyName: 'Guna',
        total: 40,
        lines: [{ id: 'pl-1', itemName: 'CAKE', quantity: 1, rate: 40, lineTotal: 40 }],
      },
    ]);
    vi.spyOn(api.items, 'list').mockResolvedValue([]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => root.render(<PartyReportByItemReportView />));

    // Before includeLines invoices arrive, must NOT render misleading "Invoice Total"
    expect(container.textContent).not.toContain('Invoice Total');

    await act(async () => {
      resolveInvoices([
        {
          id: 'inv-1',
          type: 'SALE_INVOICE',
          number: 'INV-1',
          date: todayIso,
          partyName: 'Guna',
          total: 270,
          lines: [{ id: 'sl-1', itemName: 'CAKE', quantity: 6, rate: 45, lineTotal: 270 }],
        },
      ]);
    });
    await act(async () => {});

    expect(container.textContent).toContain('Guna');
    expect(container.textContent).toContain('CAKE');
    expect(container.textContent).not.toContain('Invoice Total');
    expect(container.textContent).not.toContain('Bill Total');

    await act(async () => root.unmount());
    container.remove();
  });
});

describe('API client', () => {
  it('has both halves of reports and account (a repeated key used to drop the first half)', () => {
    expect(Object.keys(api.reports)).toEqual(expect.arrayContaining(['getProfitLoss', 'getDayBook', 'create', 'myReports', 'uploadAttachment']));
    expect(typeof api.super.account.get).toBe('function');
    expect(typeof api.super.account.update).toBe('function');
    expect(typeof api.super.account.subscription.get).toBe('function');
  });
});
