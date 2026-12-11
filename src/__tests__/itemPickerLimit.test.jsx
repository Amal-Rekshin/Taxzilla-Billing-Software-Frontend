// @vitest-environment jsdom
/** Item 11: on a large catalogue the item picker renders at most 200 matches and works out stock only for those. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TransactionGrid from '../components/common/TransactionGrid';
import itemsStorage from '../utils/itemsStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const catalogue = Array.from({ length: 5000 }, (_, i) => ({ id: `i${i}`, name: `Item ${String(i).padStart(5, '0')}`, code: `C${i}`, salePrice: 10, unit: 'NOS' }));
let container;
let root;

beforeEach(() => {
  vi.spyOn(itemsStorage, 'getLiveCatalogItems').mockReturnValue(catalogue);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const rowsOf = () => document.querySelectorAll('#item-suggestions-popover .divide-y > div.cursor-pointer');

describe('item picker on a large catalogue', () => {
  it('shows the first 200 of 5,000 items, computes stock only for those, and narrows as you type', async () => {
    const stock = vi.spyOn(itemsStorage, 'getProductStock').mockReturnValue(3);
    let rows = [{ id: 1, item: '', qty: '', rate: '' }];
    const Harness = () => {
      const [r, setR] = React.useState(rows);
      rows = r;
      return <TransactionGrid rows={r} setRows={setR} />;
    };
    act(() => root.render(<Harness />));
    const input = container.querySelector('input[placeholder="Enter item name..."]');
    act(() => { input.focus(); input.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); });

    expect(rowsOf()).toHaveLength(200);
    expect(stock.mock.calls.length).toBeLessThanOrEqual(200);
    expect(document.querySelector('[data-testid="item-picker-more"]').textContent).toContain('first 200 of 5000');

    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    act(() => { setter.call(input, 'Item 0001'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    expect(rowsOf()).toHaveLength(10); // Item 00010 … Item 00019
    expect(document.querySelector('[data-testid="item-picker-more"]')).toBeNull();
  });
});
