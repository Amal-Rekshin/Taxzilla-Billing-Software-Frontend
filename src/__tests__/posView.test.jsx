import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import TaxzillaPosView from '../components/views/sales/TaxzillaPosView';
import settingsStorage from '../utils/settingsStorage';

import { getCatalogItemsForGodown } from '../data/catalogItems';

describe('TaxzillaPosView Rendering & Structure', () => {
  it('renders TaxzillaPosView without crashing and includes Change Unit [F6]', () => {
    const html = renderToString(<TaxzillaPosView />);
    expect(html).toContain('Change Unit [F6]');
    expect(html).toContain('Change Quantity [F2]');
    expect(html).toContain('Item Discount [F3]');
    expect(html).toContain('Save &amp; Print Bill [Ctrl+P]');
    expect(html).toContain('+ New Bill [Ctrl+T]');
    expect(html).toContain('#1');
    expect(html).toContain('Ctrl+W');
  });

  it('reflects settings for primaryAction saveAndNew and wholesale toggle', () => {
    // POS-only preferences live in the firm's 'pos' namespace; shared ones come from Settings.
    settingsStorage.setNamespace('pos', { primaryAction: 'saveAndNew', billTax: false });
    settingsStorage.updateSettings({ wholesalePrice: true, freeItemQuantity: false });

    const html = renderToString(<TaxzillaPosView />);
    expect(html).toContain('Save &amp; New Bill [Ctrl+S]');
    expect(html).toContain('Sell in Wholesale price');
    expect(html).not.toContain('TAX APPLIED(₹)');
    expect(html).not.toContain('FREE QTY');

    // Clean up
    settingsStorage.resetNamespace('pos');
    settingsStorage.resetSettings();
  });

  it('checks catalog items retrieval', () => {
    const catalog = getCatalogItemsForGodown('Main Godown');
    expect(Array.isArray(catalog)).toBe(true);
  });
});
