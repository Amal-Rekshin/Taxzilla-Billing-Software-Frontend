// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const syncFromBackend = vi.fn();
const getProducts = vi.fn();
const listItems = vi.fn();

vi.mock('jsbarcode', () => ({
  default: vi.fn((el, text) => {
    if (el && el.setAttribute) {
      el.setAttribute('data-barcode-value', String(text));
    }
  }),
}));

vi.mock('../utils/itemsStorage', () => ({
  itemsStorage: {
    getProducts: () => getProducts(),
    syncFromBackend: () => syncFromBackend(),
  },
  mapBackendItemToFrontend: (item) => item,
}));

vi.mock('../services/api', () => ({
  default: {
    items: {
      list: (...a) => listItems(...a),
    },
  },
}));

vi.mock('../utils/businessProfile', () => ({
  default: {
    getProfile: () => ({ businessName: 'Amal Rekshin A Accounts' }),
  },
}));

import BarcodeGeneratorView from '../components/views/utilities/barcodeGenerator/BarcodeGeneratorView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(input, value) {
  const proto = window.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
  setter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('BarcodeGeneratorView', () => {
  let container;
  let root;

  beforeEach(() => {
    window.localStorage?.clear();
    syncFromBackend.mockReset().mockResolvedValue({});
    getProducts.mockReset().mockReturnValue([]);
    listItems.mockReset().mockResolvedValue([]);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const renderView = async () => {
    await act(async () => {
      root.render(<BarcodeGeneratorView />);
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  };

  it('syncs inventory items from backend, allows picking an item, and adds it to barcode table', async () => {
    const prod = {
      id: 'item-1',
      name: 'Wireless Mouse',
      itemCode: 'WM-101',
      code: 'WM-101',
      mrp: 799,
      salePrice: 649,
      qty: 4,
      category: 'Electronics',
      unit: 'PCS',
    };
    syncFromBackend.mockImplementation(async () => {
      getProducts.mockReturnValue([prod]);
      return { products: [prod] };
    });

    await renderView();
    expect(syncFromBackend).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('1 inventory items');

    const toggleBtn = container.querySelector('button[aria-label="Toggle inventory items"]');
    await act(async () => {
      toggleBtn.click();
    });
    const pickBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Wireless Mouse')
    );
    expect(pickBtn).toBeDefined();
    await act(async () => {
      pickBtn.click();
    });

    const codeInput = container.querySelector('input[placeholder="Enter Item Code"]');
    expect(codeInput.value).toBe('WM-101');
    expect(container.textContent).toContain('MRP: ₹ 799.00');

    const addBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Add for Barcode')
    );
    await act(async () => {
      addBtn.click();
    });

    expect(container.textContent).toContain('Wireless Mouse');
    expect(container.textContent).toContain('WM-101');
    expect(container.textContent).toContain('Ready to print 4 stickers across 1 items');
  });

  it('allows typing a custom item name & SKU and opens Preview modal cleanly', async () => {
    await renderView();

    const itemNameInput = container.querySelector('input[placeholder="Search inventory or type item name"]');
    const codeInput = container.querySelector('input[placeholder="Enter Item Code"]');
    await act(async () => {
      setInputValue(itemNameInput, 'Custom Pen');
      setInputValue(codeInput, 'PEN-09');
    });

    // Preview card should reflect actual custom code without showing placeholder MRP/Made in India overrides
    const previewCard = container.querySelector('.border-dashed');
    expect(previewCard?.textContent).toContain('PEN-09');
    expect(previewCard?.textContent).not.toContain('Made in India');

    const previewBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent.trim() === 'Preview'
    );
    expect(previewBtn.disabled).toBe(false);
    await act(async () => {
      previewBtn.click();
    });

    expect(container.textContent).toContain('Barcode Sheet Print Preview');
    expect(container.textContent).toContain('Custom Pen');
  });
});
