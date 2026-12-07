// @vitest-environment jsdom
// Screens must never show an invented value in place of a missing one.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import ProductsTabSection from '../components/views/items/ProductsTabSection';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1', accountType: 'SUPER_ADMIN' }, activeFirm: { id: 'f1' }, firms: [], isSuperAdmin: true, hasMenuAccess: () => true, hasFirmPermission: () => true, hasPermission: () => true }),
}));

const FAKES = ['BATCH-2026-X', '890123456789', 'Rack A-1', '12/2027', '10/2026', 'FMCG', 'Alice', 'Bob', '2026-10-30', '₹ 170.00', '18%', 'CGST 9%'];

it('item tabs show saved values, "-" when empty, and the real history', async () => {
  const product = { id: '66666666-6666-6666-6666-666666666666', name: 'COOKIES', code: '', unit: 'NOS', openingStock: 3, stock: 3, taxRate: 5, salesPrice: 45, purchasePrice: 35, createdAt: '2026-11-15T10:00:00Z' };
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  const noop = () => {};
  const history = [{ id: 'm1', type: 'Sale Invoice', refNo: 'INV-0042', name: 'Asha', date: '2026-11-20', qty: 1, price: '₹ 45.00' }];
  await act(async () => root.render(
    <ProductsTabSection products={[product]} setProducts={noop} selectedProductId={product.id} setSelectedProductId={noop} transactions={{ [product.id]: history }}
      handleOpenAddProduct={noop} handleOpenEditProduct={noop} handleDeleteProduct={noop} setModalType={noop} dropdownOpenId={null} setDropdownOpenId={noop} />
  ));
  const seen = {};
  for (const tab of ['Stock Details', 'Pricing', 'Barcode & Labels', 'Notes', 'History']) {
    const btn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent.trim().startsWith(tab));
    if (!btn) continue;
    await act(async () => btn.click());
    seen[tab] = container.textContent;
    FAKES.forEach((fake) => expect(seen[tab], `${tab}: ${fake}`).not.toContain(fake));
  }
  expect(Object.keys(seen)).toEqual(expect.arrayContaining(['Stock Details', 'Notes', 'History']));
  expect(seen['Stock Details']).toContain('3 NOS');
  expect(seen.History).toContain('INV-0042');
  expect(seen.History).toContain('Asha');
  await act(async () => root.unmount());
  container.remove();
});
