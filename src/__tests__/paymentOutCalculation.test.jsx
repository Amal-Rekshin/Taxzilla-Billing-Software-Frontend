import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import CreatePaymentOutModal from '../components/views/purchases/CreatePaymentOutModal';
import PaymentOutView from '../components/views/purchases/PaymentOutView';
import api from '../services/api';
import salesStorage from '../utils/salesStorage';

describe('PaymentOut Calculation & Backend Sync', () => {
  beforeEach(() => {
    if (typeof localStorage !== 'undefined') {
      localStorage.clear();
    }
    salesStorage.setPaymentsOut([]);
    vi.restoreAllMocks();
  });

  it('correctly calculates total settlement by subtracting discount from paid amount in modal preview', () => {
    const html = renderToString(
      <CreatePaymentOutModal
        onClose={() => {}}
        onSave={() => {}}
        editData={{
          partyName: 'Rekshin',
          paidAmount: 1000,
          discountAmount: 10,
        }}
      />
    );

    // Should display 990.00 (1000 - 10) instead of 1010.00
    expect(html).toContain('Total Settlement:');
    expect(html).toContain('990.00');
    expect(html).not.toContain('1,010.00');
  });

  it('salesStorage.savePaymentOut correctly manages records and updates without duplicate receipts', () => {
    const paymentRecord = {
      receiptNo: 'OUT-001',
      date: '26/10/2026',
      partyName: 'Rekshin',
      paidAmount: 1000,
      discountAmount: 10,
      total: 990,
      receivedPaid: 990,
      status: 'Paid',
    };

    salesStorage.savePaymentOut(paymentRecord);
    let list = salesStorage.getPaymentsOut();
    expect(list.length).toBe(1);
    expect(list[0].total).toBe(990);
    expect(list[0].paidAmount).toBe(1000);
    expect(list[0].discountAmount).toBe(10);

    // Save update with changed discount
    const updatedRecord = {
      ...list[0],
      discountAmount: 20,
      total: 980,
      receivedPaid: 980,
    };
    salesStorage.savePaymentOut(updatedRecord);
    list = salesStorage.getPaymentsOut();
    expect(list.length).toBe(1);
    expect(list[0].total).toBe(980);
    expect(list[0].discountAmount).toBe(20);
  });

  it('syncs payment out data from backend and correctly populates frontend fields for table', async () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const todayIso = `${yyyy}-${mm}-${dd}`;
    const todayFormatted = today.toLocaleDateString('en-GB');

    vi.spyOn(api.payments, 'list').mockImplementation(async ({ direction }) => {
      if (direction === 'OUT') {
        return {
          content: [
            {
              id: '550e8400-e29b-41d4-a716-446655440000',
              partyName: 'Rekshin',
              partyId: '660e8400-e29b-41d4-a716-446655440000',
              date: todayIso,
              amount: 990,
              mode: 'CHEQUE',
              reference: 'OUT-001 | 23213123133s3s32',
              notes: 'Vendor settlement note',
            },
          ],
        };
      }
      return { content: [] };
    });

    await salesStorage.syncFromBackend();
    const payments = salesStorage.getPaymentsOut();
    expect(payments.length).toBe(1);
    expect(payments[0].receiptNo).toBe('OUT-001');
    expect(payments[0].referenceNo).toBe('23213123133s3s32');
    expect(payments[0].date).toBe(todayFormatted);
    expect(payments[0].partyName).toBe('Rekshin');
    expect(payments[0].categoryName).toBe('Vendor Payment');
    expect(payments[0].type).toBe('Payment-Out');
    expect(payments[0].paymentType).toBe('Cheque');
    expect(payments[0].total).toBe(990);
    expect(payments[0].status).toBe('Paid');

    // Test that PaymentOutView renders the synced record
    const viewHtml = renderToString(<PaymentOutView onNavigateToCreatePaymentOut={() => {}} />);
    expect(viewHtml).toContain('Rekshin');
    expect(viewHtml).toContain('OUT-001');
    expect(viewHtml).toContain('Vendor Payment');
    expect(viewHtml).toContain('Payment-Out');
    expect(viewHtml).toContain('990.00');
  });

  it('PaymentOut list mapping retains receiptNo, partyName, and paymentType from backend response', async () => {
    vi.spyOn(api.payments, 'list').mockImplementation(async ({ direction }) => {
      if (direction === 'OUT') {
        return {
          content: [
            {
              id: '550e8400-e29b-41d4-a716-446655440001',
              partyName: 'Supplier One',
              partyId: '660e8400-e29b-41d4-a716-446655440001',
              accountId: '770e8400-e29b-41d4-a716-446655440001',
              date: '2026-12-01',
              amount: 250,
              mode: 'UPI',
              reference: 'OUT-002 | UTR99',
              notes: 'Advance',
            },
          ],
        };
      }
      return { content: [] };
    });

    await salesStorage.syncFromBackend(true);
    const payments = salesStorage.getPaymentsOut();
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      receiptNo: 'OUT-002',
      referenceNo: 'UTR99',
      partyName: 'Supplier One',
      paymentType: 'UPI',
      paymentMode: 'UPI',
      total: 250,
    });
  });
});
