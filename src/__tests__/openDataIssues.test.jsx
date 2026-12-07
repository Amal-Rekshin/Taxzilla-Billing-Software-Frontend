// @vitest-environment jsdom
// The nine data issues left open by the data visibility audit.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportTopBarFilters } from '../components/common/CommonReportFilters';
import { buildBankStatement } from '../utils/bankLedger';
import { readDocumentExtras, writeDocumentExtras } from '../utils/documentExtras';
import { buildGstr1Json } from '../utils/gstr1Json';
import { linkPayments } from '../utils/moneyMovements';
import { buildPartyLedger } from '../utils/partyLedger';
import { mapBackendTransactionToFrontend } from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const switchFirm = vi.fn();
let firms = [];
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ firms, activeFirm: firms[0] || null, switchFirm }),
}));

afterEach(() => { switchFirm.mockReset(); firms = []; });

describe('extra document fields', () => {
  it('are read from the stored JSON and bad values are ignored', () => {
    const doc = mapBackendTransactionToFrontend({ id: 'd', type: 'DELIVERY_CHALLAN', customFieldsJson: '{"vehicleNo":"TN01AB1234","irn":"X"}' });
    expect(doc.vehicleNo).toBe('TN01AB1234');
    expect(readDocumentExtras('{"supplyType":"EXPORT"}').invoiceType).toBe('EXPORT');
    expect(readDocumentExtras('{"importType":"IMPORT_GOODS","reverseCharge":true}')).toMatchObject({ billType: 'IMPORT_GOODS', reverseCharge: true });
    for (const bad of [null, '', 'x{', '[]', '{"supplyType":"HACK","reverseCharge":"yes"}']) {
      expect(readDocumentExtras(bad)).toEqual({ vehicleNo: '', reverseCharge: false, supplyType: '', importType: '' });
    }
  });

  it('a save sends only its own fields; an emptied field is sent as null', () => {
    expect(writeDocumentExtras({})).toBe('');
    expect(JSON.parse(writeDocumentExtras({ vehicleNo: ' KA01 ' }))).toEqual({ vehicleNo: 'KA01' });
    expect(JSON.parse(writeDocumentExtras({ vehicleNo: '', reverseCharge: false }))).toEqual({ vehicleNo: null, reverseCharge: null });
  });

  it('exports and SEZ supplies have their own part of the GSTR-1 file', () => {
    const inv = (supplyType, gstin) => ({ id: supplyType, docNo: supplyType, date: '01/12/2026', total: 118, taxableTotal: 100, igstTotal: 18, supplyType, gstin });
    const json = buildGstr1Json({ gstin: '33AAAAA0000A1Z5', period: '122026', invoices: [inv('EXPORT'), inv('SEZ', '29BBBBB0000B1Z5')], gstinOf: (d) => d.gstin || '' });
    expect(json.exp[0]).toMatchObject({ exp_typ: 'WPAY', inv: [{ inum: 'EXPORT' }] });
    expect(json.b2b[0].inv[0].inv_typ).toBe('SEWP');
    expect(json.b2cs).toBeUndefined();
  });
});

const sale = { id: 's1', docNo: 'INV-1', partyName: 'Asha', date: '01/12/2026', total: 300, paidAmount: 250, balance: 50 };
const sameDay = { id: 'p1', partyName: 'Asha', date: '01/12/2026', total: 100, receiptNo: 'R1', allocations: { s1: 100 } };
const later = { id: 'p2', partyName: 'Asha', date: '03/12/2026', total: 150, receiptNo: 'R2', allocations: { s1: 150 } };

describe('money is counted once', () => {
  it('money of the same day is on the document, later money on the payment', () => {
    const l = linkPayments([sale], [sameDay, later]);
    expect([l.sameDay(sale), l.leftover(sameDay), l.leftover(later), l.unexplained(sale)]).toEqual([100, 0, 150, 0]);
    expect(linkPayments([sale], []).sameDay(sale)).toBe(250); // no payment record: the paid amount itself
  });

  it('the party statement has payments, purchases and returns, and ends at the saved balance', () => {
    const rows = buildPartyLedger({
      sales: [sale, { ...sale, id: 'x', status: 'Cancelled' }],
      purchases: [{ id: 'b1', docNo: 'B-1', partyName: 'Asha', date: '02/12/2026', total: 80, paidAmount: 0, balance: 80 }],
      saleReturns: [{ id: 'r1', docNo: 'CN-1', partyName: 'Asha', date: '04/12/2026', total: 20, paidAmount: 0, balance: 20 }],
      paymentsIn: [sameDay, later], parties: [{ name: 'Asha', currentBalance: -50 }, { name: 'Other', currentBalance: 999 }], partyName: 'Asha',
    });
    expect(rows.map((r) => r.type)).toEqual(['Sale', 'Payment In', 'Purchase', 'Payment In', 'Sale Return']);
    expect(rows.map((r) => r.debit - r.credit)).toEqual([300, -100, -80, -150, -20]);
    expect([rows[4].runningBalance, rows[4].runningBalanceType]).toEqual([50, 'Cr']);
    expect(rows.reduce((t, r) => t + r.moneyIn, 0)).toBe(250);
  });

  it('the bank statement follows the chosen account with a running balance', () => {
    const accounts = [{ id: 'a1', balance: 500 }, { id: 'a2', balance: 40 }];
    const paymentsIn = [
      { id: '1', accountId: 'a1', total: 200, date: '02/12/2026', paymentMode: 'UPI' },
      { id: '2', accountId: 'a2', total: 40, date: '01/12/2026', paymentMode: 'UPI' },
      { id: '3', total: 70, date: '01/12/2026', paymentMode: 'Cash' },
    ];
    const paymentsOut = [{ id: '4', accountId: 'a1', total: 50, date: '03/12/2026', paymentMode: 'UPI' }];
    const one = buildBankStatement({ accounts, account: accounts[0], paymentsIn, paymentsOut });
    expect(one.map((r) => r.balance)).toEqual([550, 500]);
    const all = buildBankStatement({ accounts, account: null, paymentsIn, paymentsOut });
    expect(all).toHaveLength(3); // cash is not in a bank
    expect(all[2].balance).toBe(540);
  });
});

describe('report firm selector', () => {
  it('lists the real firms, shows the active one and asks before switching', async () => {
    firms = [{ id: 'f1', name: 'Alpha' }, { id: 'f2', name: 'Beta' }];
    switchFirm.mockResolvedValue({});
    const onFirmChange = vi.fn();
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(<ReportTopBarFilters period="This Month" onPeriodChange={() => {}} selectedFirm="ALL FIRMS" onFirmChange={onFirmChange} />));
    expect(onFirmChange).toHaveBeenCalledWith('Alpha');
    const find = (t, sel) => Array.from(document.querySelectorAll(sel)).find((b) => b.textContent.trim() === t);
    await act(async () => find('Alpha', 'button').click());
    await act(async () => find('Beta', 'div').click());
    expect(switchFirm).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Switch to Beta?');
    await act(async () => find('Switch firm', 'button').click());
    expect(switchFirm).toHaveBeenCalledWith('f2');
    await act(async () => root.unmount());
    container.remove();
  });
});
