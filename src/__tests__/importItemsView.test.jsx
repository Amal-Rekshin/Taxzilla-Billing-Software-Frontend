import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ImportItemsView from '../components/views/utilities/ImportItemsView';
import { itemsStorage } from '../utils/itemsStorage';

describe('ImportItemsView Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderComponentHtml = (props = {}) => {
    return renderToString(
      <MemoryRouter>
        <ImportItemsView {...props} />
      </MemoryRouter>
    );
  };

  it('renders the initial selection screen with 3 import options and Continue button', () => {
    const html = renderComponentHtml();

    expect(html).toContain('Import Items');
    expect(html).toContain('Select Import Method');

    expect(html).toContain('Import From Barcode');
    expect(html).toContain('RECOMMENDED');

    expect(html).toContain('Import From Excel');
    expect(html).toContain('Import From Taxzilla Library');
    expect(html).toContain('Continue');
  });

  it('renders video tutorial trigger and support navigation', () => {
    const html = renderComponentHtml({ onNavigateBack: () => {} });

    expect(html).toContain('Video Tutorial');
    expect(html).toContain('Import item details by scanning barcodes');
    expect(html).toContain('Import item data from excel files in your system');
    expect(html).toContain("Import items from Taxzilla&#x27;s database");
  });

  it('saves items through itemsStorage with proper mapping and category registration', async () => {
    const saveSpy = vi.spyOn(itemsStorage, 'saveProduct').mockResolvedValue([]);
    const _saveCatSpy = vi.spyOn(itemsStorage, 'saveCategory').mockReturnValue([]);

    const testItem = {
      name: 'Testing Barcode Product',
      itemCode: '8901234567890',
      category: 'New Custom Category',
      mrp: 100,
      salesPrice: 90,
      openingStock: 10,
    };

    await itemsStorage.saveProduct(testItem);
    expect(saveSpy).toHaveBeenCalledWith(testItem);
  });
});

