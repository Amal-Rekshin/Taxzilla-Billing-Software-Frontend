// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatDateDisplay, getLiveDatePresets } from '../utils/dateUtils';

// Cash sale invoices: one inside the current financial year, one in the previous one.
const fy = getLiveDatePresets()['This Financial Year'];
const inFy = formatDateDisplay(fy.start);
const prevFyDay = new Date(fy.start.getFullYear() - 1, 5, 15);
const beforeFy = formatDateDisplay(prevFyDay);

// Partial mocks: keep each module's named exports, replace the default store with empty lists.
const emptyStore = (extra = {}) =>
  new Proxy({ EVENT_NAME: 'mock_storage_event', ...extra }, { get: (t, k) => (k in t ? t[k] : () => []) });

vi.mock('../utils/salesStorage', async (importOriginal) => ({
  ...(await importOriginal()),
  default: emptyStore({
    getSaleInvoices: () => [
      { id: 'a', invoiceNo: 'INV-IN-FY', date: inFy, total: 100, paymentType: 'Cash', partyName: 'In FY' },
      { id: 'b', invoiceNo: 'INV-OLD', date: beforeFy, total: 40, paymentType: 'Cash', partyName: 'Old' },
    ],
  }),
}));
vi.mock('../utils/journalStorage', async (importOriginal) => ({ ...(await importOriginal()), default: emptyStore() }));
vi.mock('../utils/accountsStorage', async (importOriginal) => ({ ...(await importOriginal()), default: emptyStore() }));
vi.mock('../utils/partiesStorage', async (importOriginal) => ({ ...(await importOriginal()), default: emptyStore() }));
vi.mock('../components/common/TopNavbar', () => ({ default: () => null }));

const { default: AccountStatementsView } = await import('../components/views/accounting/AccountStatementsView');

describe('Account Statement period filter', () => {
  let root;
  let container;

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const render = async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/account-statements?account=Cash']}>
          <AccountStatementsView />
        </MemoryRouter>
      );
    });
  };

  const click = async (el) => {
    await act(async () => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  };
  const byText = (selector, text) =>
    [...container.querySelectorAll(selector)].find((el) => el.textContent.trim() === text);

  it('defaults to the live financial year and carries older entries into the opening balance', async () => {
    await render();
    expect(container.textContent).toContain(`${fy.startDisplay} To ${fy.endDisplay}`);
    expect(container.textContent).toContain('INV-IN-FY');
    expect(container.textContent).not.toContain('INV-OLD');
    expect(container.textContent).toMatch(/Opening Balance:\s*₹ 40\.00/);
  });

  it('switching to All Time shows every entry with zero opening balance', async () => {
    await render();
    await click(byText('button', 'This Financial Year'));
    await click(byText('div', 'All Time'));
    expect(container.textContent).toContain('INV-IN-FY');
    expect(container.textContent).toContain('INV-OLD');
    expect(container.textContent).toMatch(/Opening Balance:\s*₹ 0\.00/);
  });

  it('Previous Financial Year shows only the older entry', async () => {
    await render();
    await click(byText('button', 'This Financial Year'));
    await click(byText('div', 'Previous Financial Year'));
    expect(container.textContent).toContain('INV-OLD');
    expect(container.textContent).not.toContain('INV-IN-FY');
  });
});
