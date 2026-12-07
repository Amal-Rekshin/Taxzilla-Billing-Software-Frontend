import React from 'react';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import CreatePurchaseBillFull from '../components/views/purchases/CreatePurchaseBillFull';
import salesStorage from '../utils/salesStorage';

describe('CreatePurchaseBillFull Bill Number Preview', () => {
  beforeEach(() => {
    salesStorage.savePurchaseDraftTabs([]);
    salesStorage.clearActiveEditPurchase();
    salesStorage.setPurchaseBills([]);
  });

  it('renders initial purchase bill tab with auto-generated preview bill number PUR-0001', () => {
    const html = renderToString(<CreatePurchaseBillFull onClose={() => {}} />);
    expect(html).toContain('Purchase #1');
    expect(html).toContain('Bill Number');
    // The input value must contain PUR-0001 preview
    expect(html).toContain('value="PUR-0001"');
    expect(html).toContain('placeholder="PUR-0001"');
  });

  it('renders preview bill number respecting existing purchase bills in storage', () => {
    salesStorage.setPurchaseBills([
      { id: '1', billNo: 'PUR-0007' },
      { id: '2', billNo: 'PUR-0008' },
    ]);

    const html = renderToString(<CreatePurchaseBillFull onClose={() => {}} />);
    expect(html).toContain('Purchase #1');
    expect(html).toContain('value="PUR-0009"');
    expect(html).toContain('placeholder="PUR-0009"');
  });

  it('restores draft tabs and automatically populates bill number preview if previously blank', () => {
    salesStorage.savePurchaseDraftTabs([
      {
        id: 101,
        name: 'Purchase #1',
        billNumber: '', // legacy draft with empty bill number
        rows: [],
      },
      {
        id: 102,
        name: 'Purchase #2',
        billNumber: '',
        rows: [],
      },
    ]);

    const html = renderToString(<CreatePurchaseBillFull onClose={() => {}} />);
    // Tab #1 should receive PUR-0001 preview
    expect(html).toContain('value="PUR-0001"');
  });
});
