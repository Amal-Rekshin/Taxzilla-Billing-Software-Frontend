import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      sales: {
        ...actual.default.sales,
        cancelInvoice: vi.fn().mockResolvedValue(true),
        deleteInvoice: vi.fn().mockResolvedValue(true),
        listInvoices: vi.fn().mockResolvedValue({ content: [] }),
      },
    },
  };
});

import api from '../services/api';
import {
  actionBlockReason,
  actionState,
  compareInvoicesNewestFirst,
  deriveInvoiceStatus,
  displayPaymentType,
  readableError,
  rowMenu,
} from '../utils/invoiceActionGuards';
import { parseDate } from '../utils/dateUtils';
import salesStorage from '../utils/salesStorage';

const UUID = '11111111-2222-3333-4444-555555555555';

// The rules live on the server (InvoiceActionPolicy). These helpers only render its per-row `allowedActions`.
describe('row menu renders the server allowedActions', () => {
  const row = {
    id: UUID,
    allowedActions: {
      EDIT: { state: 'VIEW_ONLY', code: 'INVOICE_CANCELLED', reason: 'Cancelled invoices are view only' },
      RECEIVE_PAYMENT: { state: 'HIDDEN', code: 'INVOICE_CANCELLED', reason: 'Invoice is cancelled' },
      CANCEL: { state: 'HIDDEN', code: 'INVOICE_CANCELLED' },
      DELETE: { state: 'DISABLED', code: 'NOT_LATEST_IN_SERIES', reason: 'Cancel instead, to keep the number series unbroken' },
      SHARE: { state: 'HIDDEN' },
      DUPLICATE: { state: 'ENABLED' },
      PRINT: { state: 'ENABLED' },
    },
  };

  it('hidden labels are left out, disabled labels carry the server reason', () => {
    const { hidden, disabled } = rowMenu(row);
    expect(hidden).toEqual(expect.arrayContaining(['Receive Payment', 'Cancel Invoice', 'Share']));
    expect(hidden).not.toContain('Duplicate');
    expect(disabled).toEqual({ Delete: 'Cancel instead, to keep the number series unbroken' });
  });

  it('VIEW_ONLY edit is runnable (opens read-only); HIDDEN/DISABLED actions return their reason', () => {
    expect(actionState(row, 'EDIT').state).toBe('VIEW_ONLY');
    expect(actionBlockReason(row, 'EDIT')).toBeNull();
    expect(actionBlockReason(row, 'RECEIVE_PAYMENT')).toBe('Invoice is cancelled');
    expect(actionBlockReason(row, 'DUPLICATE')).toBeNull();
  });

  it('an action the server did not list is not offered', () => {
    expect(actionState(row, 'OPEN_PDF').state).toBe('HIDDEN');
  });

  it('a row only in this browser (no allowedActions) offers only edit, duplicate, preview and print', () => {
    const local = { id: 'local-1' };
    expect(rowMenu(local).hidden).toEqual(expect.arrayContaining(['Receive Payment', 'Cancel Invoice', 'Delete', 'Open PDF', 'View History', 'Share']));
    ['EDIT', 'DUPLICATE', 'PREVIEW', 'PRINT'].forEach((k) => expect(actionState(local, k).state).toBe('ENABLED'));
  });

  it('readableError drops the reason code prefix of a 409 message', () => {
    expect(readableError(new Error('PAYMENTS_ALLOCATED: Reverse those payments first'))).toBe('Reverse those payments first');
    expect(readableError('Network down')).toBe('Network down');
  });
});

describe('default ordering and payment type display', () => {
  it('sorts same-date invoices by number descending, newer dates first', () => {
    const rows = [
      { docNo: 'INV-0009', date: '10/11/2026' },
      { docNo: 'INV-0012', date: '10/11/2026' },
      { docNo: 'INV-0013', date: '09/11/2026' },
      { docNo: 'INV-0010', date: '10/11/2026' },
    ];
    rows.sort((a, b) => compareInvoicesNewestFirst(a, b, parseDate));
    expect(rows.map((r) => r.docNo)).toEqual(['INV-0012', 'INV-0010', 'INV-0009', 'INV-0013']);
  });
  it('"Cash" with nothing received is shown as Credit (INV-0007 case)', () => {
    expect(displayPaymentType({ paymentType: 'Cash', received: 0, balance: 100, status: 'Unpaid' })).toBe('Credit');
    expect(displayPaymentType({ paymentType: 'Cash', received: 100, balance: 0, status: 'Paid' })).toBe('Cash');
    expect(displayPaymentType({ paymentType: 'UPI', received: 0, balance: 100 })).toBe('UPI');
  });
});

describe('deriveInvoiceStatus', () => {
  const now = new Date(2026, 10, 24);
  const d = (iso) => parseDate(iso);
  it('Paid / Partial / Unpaid / Cancelled / Overdue from balance, due date and cancelled state', () => {
    expect(deriveInvoiceStatus({ total: 100, received: 100, balance: 0, dueDate: '01/01/2026' }, d, now)).toBe('Paid');
    expect(deriveInvoiceStatus({ total: 100, received: 40, balance: 60, dueDate: '30/11/2026' }, d, now)).toBe('Partial');
    expect(deriveInvoiceStatus({ total: 100, received: 0, balance: 100, dueDate: '24/11/2026' }, d, now)).toBe('Unpaid');
    expect(deriveInvoiceStatus({ total: 100, received: 0, balance: 100, dueDate: '23/11/2026' }, d, now)).toBe('Overdue');
    expect(deriveInvoiceStatus({ total: 100, received: 0, balance: 0, status: 'Cancelled' }, d, now)).toBe('Cancelled');
  });
  it('never returns an empty status, whatever the backend sent', () => {
    [undefined, null, '', 'ISSUED', 'weird'].forEach((status) => {
      expect(deriveInvoiceStatus({ status, total: 10, balance: 10 }, d, now)).toBeTruthy();
    });
  });
});

describe('salesStorage confirmed cancel / delete', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    salesStorage.setSaleInvoices([
      { id: UUID, docNo: 'INV-0001', party: 'A', total: 100, balance: 100, status: 'Unpaid' },
    ]);
  });

  it('cancel: row only changes after the backend accepted, then shows the server values (balance kept)', async () => {
    api.sales.listInvoices.mockResolvedValue({
      content: [{ id: UUID, number: 'INV-0001', prefix: '', total: 100, balance: 100, paidAmount: 0, status: 'CANCELLED', type: 'SALE_INVOICE', partyName: 'A' }],
    });
    const res = await salesStorage.cancelSaleInvoiceConfirmed(UUID);
    expect(res.ok).toBe(true);
    expect(api.sales.cancelInvoice).toHaveBeenCalledWith(UUID);
    expect(salesStorage.getSaleInvoices()[0].status).toBe('Cancelled');
    // F-22: the balance is never zeroed locally; the server keeps it on a cancelled invoice
    expect(salesStorage.getSaleInvoices()[0].balance).toBe(100);
  });

  it('cancel: backend failure leaves the invoice untouched', async () => {
    api.sales.cancelInvoice.mockRejectedValueOnce(new Error('boom'));
    const res = await salesStorage.cancelSaleInvoiceConfirmed(UUID);
    expect(res).toEqual({ ok: false, error: 'boom' });
    const inv = salesStorage.getSaleInvoices()[0];
    expect(inv.status).toBe('Unpaid');
    expect(inv.balance).toBe(100);
  });

  it('cancel is idempotent for an already cancelled invoice', async () => {
    api.sales.listInvoices.mockResolvedValue({
      content: [{ id: UUID, number: 'INV-0001', prefix: '', total: 100, balance: 100, paidAmount: 0, status: 'CANCELLED', type: 'SALE_INVOICE', partyName: 'A' }],
    });
    await salesStorage.cancelSaleInvoiceConfirmed(UUID);
    api.sales.cancelInvoice.mockClear();
    const res = await salesStorage.cancelSaleInvoiceConfirmed(UUID);
    expect(res.ok).toBe(true);
    expect(api.sales.cancelInvoice).not.toHaveBeenCalled();
  });

  it('delete: backend failure keeps the row and the recycle bin empty', async () => {
    api.sales.deleteInvoice.mockRejectedValueOnce(new Error('blocked by server'));
    const res = await salesStorage.deleteSaleInvoiceConfirmed(UUID);
    expect(res.ok).toBe(false);
    expect(salesStorage.getSaleInvoices()).toHaveLength(1);
    expect(JSON.parse(sessionStorage.getItem('taxzilla_recycle_bin') || '[]')).toHaveLength(0);
  });

  it('delete: success removes the row, uses the recycle bin, and does NOT renumber locally for server-backed invoices', async () => {
    const OTHER = '99999999-2222-3333-4444-555555555555';
    salesStorage.setSaleInvoices([
      { id: UUID, docNo: 'INV-0001', party: 'A', total: 100, balance: 100, status: 'Unpaid' },
      { id: OTHER, docNo: 'INV-0002', party: 'B', total: 100, balance: 100, status: 'Unpaid' },
    ]);
    // The server is the authority on numbering: after deleting it reports the surviving invoice.
    api.sales.listInvoices.mockResolvedValueOnce({
      content: [{ id: OTHER, number: 'INV-0002', prefix: '', total: 100, balance: 100, paidAmount: 0, status: 'UNPAID', type: 'SALE_INVOICE', partyName: 'B' }],
    });
    const res = await salesStorage.deleteSaleInvoiceConfirmed(UUID);
    expect(res.ok).toBe(true);
    expect(api.sales.deleteInvoice).toHaveBeenCalledWith(UUID);
    const left = salesStorage.getSaleInvoices();
    expect(left).toHaveLength(1);
    expect(left[0].docNo).toBe('INV-0002');
    expect(JSON.parse(sessionStorage.getItem('taxzilla_recycle_bin') || '[]')).toHaveLength(1);
  });
});

describe('salesStorage edit of a saved invoice (F-27, F-28)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    salesStorage.setSaleInvoices([
      { id: UUID, docNo: 'INV-0001', party: 'A', total: 100, balance: 100, status: 'Unpaid', version: 3 },
    ]);
  });

  it('a refused update is undone and reported; it never creates a second invoice', async () => {
    api.sales.updateInvoice = vi.fn().mockRejectedValue(new Error('INVOICE_CANCELLED: Cancelled invoices are view only'));
    api.sales.createInvoice = vi.fn();
    await expect(salesStorage.saveSaleInvoice({ id: UUID, docNo: 'INV-0001', party: 'A', partyId: '77777777-7777-4777-8777-777777777777', total: 250, balance: 250 }))
      .rejects.toThrow(/Cancelled invoices are view only/);
    expect(api.sales.createInvoice).not.toHaveBeenCalled();
    const rows = salesStorage.getSaleInvoices();
    expect(rows).toHaveLength(1);
    expect(rows[0].total).toBe(100);
  });

  it('sends the loaded version, and the row then shows the server values', async () => {
    api.sales.updateInvoice = vi.fn().mockResolvedValue({
      id: UUID, number: 'INV-0001', prefix: '', total: 236, balance: 236, paidAmount: 0, status: 'UNPAID', type: 'SALE_INVOICE',
      partyName: 'A', version: 4, allowedActions: { CANCEL: { state: 'ENABLED' } },
    });
    await salesStorage.saveSaleInvoice({ id: UUID, docNo: 'INV-0001', party: 'A', partyId: '77777777-7777-4777-8777-777777777777', total: 250, balance: 250 });
    expect(api.sales.updateInvoice.mock.calls[0][1].version).toBe(3);
    const row = salesStorage.getSaleInvoices()[0];
    expect(row.total).toBe(236);
    expect(row.balance).toBe(236);
    expect(row.version).toBe(4);
    expect(row.allowedActions.CANCEL.state).toBe('ENABLED');
  });
});
