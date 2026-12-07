/** @vitest-environment jsdom */
// Purchase Return / Sale Return list filters: the page opens on every return (not just this month) and the type
// dropdown offers only types that exist. The Firm filter is covered in firmFilter.test.jsx.
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SaleReturnView from '../components/views/sales/SaleReturnView';
import { PreviewProvider } from '../context/PreviewContext';
import salesStorage from '../utils/salesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const TODAY = new Date().toLocaleDateString('en-GB');
const note = (n, date, firmName) => ({
  id: `r-${n}`, refNo: `DN-${n}`, returnNo: `DN-${n}`, partyName: `Vendor ${n}`, categoryName: 'Purchase Return',
  type: 'Purchase Return', total: 100, receivedPaid: 0, balance: 100, status: 'Unpaid', date, firmName,
});
const NOTES = [note(1, TODAY, 'Alpha Traders'), note(2, '14/08/2024', 'Alpha Traders'), note(3, '03/11/2023', 'Beta Stores')];

let container;
let root;

async function render(mode = 'purchase-return') {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <PreviewProvider>
          <SaleReturnView mode={mode} onNavigateToCreateDebitNote={() => {}} onNavigateToCreateCreditNote={() => {}} />
        </PreviewProvider>
      </MemoryRouter>
    );
  });
  await act(async () => {});
}

const refNos = () => Array.from(container.querySelectorAll('tbody td')).map((td) => td.textContent).filter((t) => /^DN-\d+$/.test(t));
const selects = () => Array.from(container.querySelectorAll('select'));
const optionTexts = (select) => Array.from(select.options).map((o) => o.textContent);
async function choose(select, value) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, value);
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(salesStorage, 'getPurchaseReturns').mockReturnValue(NOTES);
  vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue(undefined);
});

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  container?.remove();
  root = null;
});

describe('Purchase Return list filters', () => {
  it('opens on every debit note, including ones from earlier months and years', async () => {
    await render();
    expect(container.textContent).toContain('All Purchase Returns');
    expect(container.textContent).toContain('All Dates');
    expect(refNos()).toEqual(expect.arrayContaining(['DN-1', 'DN-2', 'DN-3']));
  });

  it('offers only the transaction types the records have, and choosing one keeps them', async () => {
    await render();
    const typeSelect = selects()[0];
    expect(optionTexts(typeSelect)).toEqual(['All Transaction', 'Purchase Return']);

    await choose(typeSelect, 'Purchase Return');
    expect(refNos()).toHaveLength(3);
  });

  it('the Sale Return page opens on all sale returns too', async () => {
    vi.spyOn(salesStorage, 'getSaleReturns').mockReturnValue([]);
    await render('sale-return');
    expect(container.textContent).toContain('All Sale Returns');
    expect(optionTexts(selects()[0])).toEqual(['All Transaction', 'Sale Return']);
  });
});
