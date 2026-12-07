import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import AddExpenseFullPage from '../components/views/reports/AddExpenseFullPage';
import salesStorage from '../utils/salesStorage';

describe('AddExpenseFullPage Component', () => {
  beforeEach(() => {
    salesStorage.clearExpenseDraftTabs();
    salesStorage.setExpenses([]);
  });

  it('renders initial expense tab with category, expense number, and default rows', () => {
    const html = renderToString(<AddExpenseFullPage onClose={() => {}} />);

    expect(html).toContain('Expense #1');
    expect(html).toContain('Office Rent &amp; Maintenance');
    expect(html).toContain('Expense No');
    expect(html).toContain('ADD ROW');
    expect(html).toContain('Save');
    expect(html).toContain('GST Mode');
  });

  it('renders with edit data properly populated in all fields', () => {
    const editData = {
      id: 999,
      expenseNo: 'EXP-0042',
      categoryName: 'Printing & Stationery',
      partyName: 'City Mart',
      phoneNo: '9876543210',
      total: 1500,
      paymentType: 'UPI / QR',
      description: 'Business cards and flyers',
      items: [
        {
          id: 1,
          item: 'Flyers 500 pcs',
          qty: 1,
          priceUnit: '1500',
          amount: 1500,
          taxPercent: '18%',
        }
      ]
    };

    const html = renderToString(<AddExpenseFullPage editData={editData} onClose={() => {}} />);

    expect(html).toContain('Edit Expense #42');
    expect(html).toContain('Printing &amp; Stationery');
    expect(html).toContain('City Mart');
    expect(html).toContain('Flyers 500 pcs');
    expect(html).toContain('Business cards and flyers');
  });

  it('renders columns including HSN, Description, Unit, Price, Discount, Tax and Amount', () => {
    const html = renderToString(<AddExpenseFullPage onClose={() => {}} />);

    expect(html).toContain('ITEM / SERVICE');
    expect(html).toContain('HSN/SAC');
    expect(html).toContain('DESCRIPTION');
    expect(html).toContain('QTY');
    expect(html).toContain('UNIT');
    expect(html).toContain('PRICE/UNIT');
    expect(html).toContain('DISCOUNT');
    expect(html).toContain('TAX');
    expect(html).toContain('AMOUNT');
  });

  it('renders footer controls: Print Voucher, Share, Save & New, Save & Print, Save', () => {
    const html = renderToString(<AddExpenseFullPage onClose={() => {}} />);

    expect(html).toContain('Print Voucher');
    expect(html).toContain('Share');
    expect(html).toContain('Save &amp; New');
    expect(html).toContain('Save &amp; Print');
    expect(html).toContain('Save');
  });

  it('renders interactive category select trigger with title and add button', () => {
    const html = renderToString(<AddExpenseFullPage onClose={() => {}} />);

    expect(html).toContain('title="Click to view and select category"');
    expect(html).toContain('Expense Category');
    expect(html).toContain('+ Add');
    expect(html).toContain('Paid To / Vendor (Optional)');
  });
});
