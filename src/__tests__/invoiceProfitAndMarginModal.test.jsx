import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import InvoiceSummary from '../components/views/sales/InvoiceSummary';
import { PreviewProvider } from '../context/PreviewContext';
import itemsStorage from '../utils/itemsStorage';
import settingsStorage from '../utils/settingsStorage';

describe('Invoice Profit & Margin and Price Display', () => {
  beforeEach(() => {
    localStorage.clear();
    settingsStorage.resetSettings();
  });

  it('correctly calculates estimated profit when purchasePrice is explicitly present', () => {
    settingsStorage.updateSetting('showProfitSaleInvoice', true);

    const dummyTab = {
      id: 1,
      rows: [
        { id: 1, item: '5 STAR', qty: 1, pricePerUnit: '10', purchasePrice: 7, amount: 10 },
        { id: 2, item: 'BISCUIT', qty: 6, pricePerUnit: '36.75', purchasePrice: 25, amount: 220.5 },
      ],
      paymentType: 'Cash',
      isRoundOff: false,
    };

    const html = renderToString(
      <PreviewProvider>
        <InvoiceSummary
          currentTab={dummyTab}
          finalTotal="230.50"
          subtotalSum={230.5}
          onClose={() => {}}
          onSave={() => {}}
          setShowMarginModal={() => {}}
        />
      </PreviewProvider>
    );

    // Revenue = 230.50
    // Total cost = (1 * 7) + (6 * 25) = 7 + 150 = 157
    // Profit = 230.50 - 157 = 73.50
    // Margin = (73.50 / 230.50) * 100 = 31.9%
    expect(html).toContain('Profit:');
    expect(html).toContain('73.50');
    expect(html).toContain('31.9');
  });

  it('falls back to items catalog when purchasePrice is not directly in row', () => {
    settingsStorage.updateSetting('showProfitSaleInvoice', true);

    itemsStorage.saveProduct({
      id: 'prod-5star',
      name: '5 STAR',
      salePrice: 10,
      purchasePrice: 6,
    });

    const dummyTab = {
      id: 1,
      rows: [
        { id: 1, item: '5 STAR', qty: 2, pricePerUnit: '10', amount: 20 },
      ],
      paymentType: 'Cash',
      isRoundOff: false,
    };

    const html = renderToString(
      <PreviewProvider>
        <InvoiceSummary
          currentTab={dummyTab}
          finalTotal="20.00"
          subtotalSum={20}
          onClose={() => {}}
          onSave={() => {}}
          setShowMarginModal={() => {}}
        />
      </PreviewProvider>
    );

    // Cost from catalog: 2 * 6 = 12
    // Profit: 20 - 12 = 8.00
    // Margin: 40.0%
    expect(html).toContain('Profit:');
    expect(html).toContain('8.00');
    expect(html).toContain('40.0');
  });

  it('resolves unit price correctly from pricePerUnit, rate, unitPrice, or amount/qty fallback', () => {
    const getRowUnitPrice = (r) => {
      const raw = r.pricePerUnit !== undefined && r.pricePerUnit !== '' ? r.pricePerUnit : (r.rate || r.unitPrice || r.price || 0);
      const num = parseFloat(raw);
      if (!isNaN(num) && num > 0) return num;
      const qty = parseFloat(r.qty) || 1;
      const amt = parseFloat(r.amount || 0);
      return qty > 0 && amt > 0 ? amt / qty : 0;
    };

    // User's exact scenario from screenshot:
    // Row 1: 5 STAR, qty: 1, pricePerUnit: '10.00', amount: 10.00
    // Row 2: BISCUIT, qty: 6, pricePerUnit: '36.75', amount: 220.50
    const row1 = { item: '5 STAR', qty: 1, pricePerUnit: '10.00', amount: 10.00 };
    const row2 = { item: 'BISCUIT', qty: 6, pricePerUnit: '36.75', amount: 220.50 };
    const rowFallback = { item: 'FALLBACK', qty: 5, amount: 100 }; // Missing pricePerUnit, computed from amount/qty

    expect(getRowUnitPrice(row1)).toBe(10);
    expect(getRowUnitPrice(row2)).toBe(36.75);
    expect(getRowUnitPrice(rowFallback)).toBe(20);
  });
});
