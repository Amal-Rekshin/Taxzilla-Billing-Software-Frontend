import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import TransactionGrid from '../components/common/TransactionGrid';
import InvoiceHeader from '../components/views/sales/InvoiceHeader';
import InvoiceSummary from '../components/views/sales/InvoiceSummary';
import { PreviewProvider } from '../context/PreviewContext';
import salesStorage from '../utils/salesStorage';
import settingsStorage from '../utils/settingsStorage';

describe('Transaction Settings Reflection Tests', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  it('1. Transaction Prefixes reflect correctly across all voucher number generators', () => {
    // Configure custom prefixes in settingsStorage
    settingsStorage.updateSetting('prefixes', {
      sale: 'MYINV',
      creditNote: 'MYCN',
      saleOrder: 'MYSO',
      purchaseOrder: 'MYPO',
      estimate: 'MYEST',
      proformaInvoice: 'MYPI',
      deliveryChallan: 'MYDC',
      paymentIn: 'MYRCPT',
    });

    expect(salesStorage.getNextSaleInvoiceNumber()).toContain('MYINV');
    expect(salesStorage.getNextCreditNoteNumber()).toContain('MYCN');
    expect(salesStorage.getNextSaleOrderNumber()).toContain('MYSO');
    expect(salesStorage.getNextPurchaseOrderNumber()).toContain('MYPO');
    expect(salesStorage.getNextEstimateNumber()).toContain('MYEST');
    expect(salesStorage.getNextProformaNumber()).toContain('MYPI');
    expect(salesStorage.getNextDeliveryChallanNumber()).toContain('MYDC');
    expect(salesStorage.getNextPaymentInNumber()).toContain('MYRCPT');
  });

  it('2. Invoice / Bill No toggle hides invoice number when false and shows when true', () => {
    settingsStorage.updateSetting('invoiceBillNo', true);
    const htmlTrue = renderToString(
      <InvoiceHeader
        invoiceNo="INV-001"
        setInvoiceNo={() => {}}
        invoiceDate="2026-11-10"
        setInvoiceDate={() => {}}
      />
    );
    expect(htmlTrue).toContain('Invoice Number');

    settingsStorage.updateSetting('invoiceBillNo', false);
    const htmlFalse = renderToString(
      <InvoiceHeader
        invoiceNo="INV-001"
        setInvoiceNo={() => {}}
        invoiceDate="2026-11-10"
        setInvoiceDate={() => {}}
      />
    );
    expect(htmlFalse).not.toContain('Invoice Number');
  });

  it('3. Show Profit while making Sale Invoice renders live profit badge', () => {
    settingsStorage.updateSetting('showProfitSaleInvoice', true);

    const dummyTab = {
      id: 1,
      rows: [
        { id: 1, item: 'Widget A', qty: 10, pricePerUnit: 100, purchasePrice: 60, amount: 1000 },
      ],
      paymentType: 'Cash',
      isRoundOff: false,
    };

    const html = renderToString(
      <PreviewProvider>
        <InvoiceSummary
          currentTab={dummyTab}
          finalTotal="1000.00"
          subtotalSum={1000}
          onClose={() => {}}
          onSave={() => {}}
          setShowMarginModal={() => {}}
        />
      </PreviewProvider>
    );

    // Look for profit badge rendered when showProfitSaleInvoice is true
    expect(html).toContain('Profit: ₹');
    expect(html).toContain('400.00');
  });

  it('4. Items table reflects Free Item Quantity, Count text, and recent price pills', () => {
    settingsStorage.updateSetting('freeItemQuantity', true);
    settingsStorage.updateSetting('countText', true);
    settingsStorage.updateSetting('countCustomText', 'Boxes');
    settingsStorage.updateSetting('showLast5SalePrice', true);

    const initialRows = [
      {
        id: 1,
        item: 'Sample Goods',
        qty: '2',
        freeQty: '1',
        pricePerUnit: '150.00',
        amount: '300.00',
        unit: 'NOS',
        discountPercent: '',
        discountAmount: '',
        taxPercent: 'None',
        taxAmount: '',
      },
    ];

    const html = renderToString(
      <TransactionGrid
        rows={initialRows}
        setRows={() => {}}
        handleRowChange={() => {}}
      />
    );

    // Free Qty column header exists
    expect(html).toContain('FREE QTY');
    // Count custom header exists
    expect(html).toContain('BOXES');
    // Recent price pill label exists
    expect(html).toContain('Last 5 Sale:');
  });

  it('5. Quantity and Free Quantity inputs always step by 1 even when itemQtyDecimals allows decimals', () => {
    const rows = [
      {
        id: 1,
        item: 'Widget',
        qty: '5',
        freeQty: '1',
        pricePerUnit: '100.00',
        amount: '500.00',
      },
    ];

    settingsStorage.updateSetting('freeItemQuantity', true);
    settingsStorage.updateSetting('itemQtyDecimals', 0);

    const html = renderToString(
      <TransactionGrid
        rows={rows}
        setRows={() => {}}
        handleRowChange={() => {}}
      />
    );

    expect(html).toMatch(/<input[^>]*step="1"[^>]*value="5"/);
    expect(html).toMatch(/<input[^>]*step="1"[^>]*value="1"/);

    settingsStorage.updateSetting('itemQtyDecimals', 2);
    const html2 = renderToString(
      <TransactionGrid rows={rows} setRows={() => {}} handleRowChange={() => {}} />
    );
    expect(html2).toMatch(/<input[^>]*step="1"[^>]*value="5"/);
    expect(html2).toMatch(/<input[^>]*step="1"[^>]*value="1"/);
  });
});
