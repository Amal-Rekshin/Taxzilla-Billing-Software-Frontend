// @vitest-environment jsdom
/** Item 11: a catalogue of thousands of items mounts only the rows in view; small catalogues render as before. */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProductsTabSection from '../components/views/items/ProductsTabSection';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', accountType: 'SUPER_ADMIN' }, activeFirm: { id: 'f1' }, firms: [], isSuperAdmin: true, hasMenuAccess: () => true, hasFirmPermission: () => true, hasPermission: () => true }),
}));

const products = (n) => Array.from({ length: n }, (_, i) => ({ id: `it-${i}`, name: `ITEM ${String(i).padStart(5, '0')}`, unit: 'NOS', stock: 1 }));
const noop = () => {};
let container;
let root;
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

const render = async (list) => act(async () => root.render(
  <ProductsTabSection products={list} setProducts={noop} selectedProductId={list[0].id} setSelectedProductId={noop} transactions={{}}
    handleOpenAddProduct={noop} handleOpenEditProduct={noop} handleDeleteProduct={noop} setModalType={noop} dropdownOpenId={null} setDropdownOpenId={noop} />,
));
const mountedRows = () => [...container.querySelectorAll('div.truncate > div.uppercase')].filter((d) => d.textContent.startsWith('ITEM ')).length;

describe('items list', () => {
  it('mounts only a window of 4,000 items', async () => {
    await render(products(4000));
    expect(container.querySelector('[data-testid="item-list-virtual"]')).not.toBeNull();
    expect(mountedRows()).toBeGreaterThan(0);
    expect(mountedRows()).toBeLessThan(60);
  });

  it('renders a small catalogue in full', async () => {
    await render(products(25));
    expect(container.querySelector('[data-testid="item-list-virtual"]')).toBeNull();
    expect(mountedRows()).toBe(25);
  });
});
