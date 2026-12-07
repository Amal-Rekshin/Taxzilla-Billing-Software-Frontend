// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import JournalEntriesView from '../components/views/accounting/JournalEntriesView';
import api, { authStore } from '../services/api';

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: { name: 'Rekshin Admin', firmName: 'Rekshin Space' } }),
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let container;
let root;

const flush = async () => {
  for (let i = 0; i < 6; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {
      await Promise.resolve();
    });
  }
};

beforeEach(() => {
  vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
  vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
  vi.spyOn(authStore, 'getBusinessId').mockReturnValue('11111111-1111-4111-8111-111111111111');
  vi.spyOn(authStore, 'shouldSkipFirmSync').mockReturnValue(false);
  vi.spyOn(api.journal, 'list').mockResolvedValue([]);
  vi.spyOn(api.accounts, 'list').mockResolvedValue([]);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

describe('JournalEntriesView suggestion lists', () => {
  it('renders only custom suggestion dropdowns without native browser datalist popups', async () => {
    act(() => root.render(<MemoryRouter><JournalEntriesView /></MemoryRouter>));
    await flush();

    const newBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('Add Journal Entry'));
    expect(newBtn).toBeTruthy();

    await act(async () => {
      newBtn.click();
    });
    await flush();

    expect(container.querySelectorAll('datalist')).toHaveLength(0);

    const typeInput = container.querySelector('input[placeholder="e.g. General / Adjustment"]');
    const companyInput = container.querySelector('input[placeholder="e.g. Corporate / Firm Name (Optional)"]');
    expect(typeInput).toBeTruthy();
    expect(companyInput).toBeTruthy();
    expect(typeInput.getAttribute('list')).toBeNull();
    expect(companyInput.getAttribute('list')).toBeNull();
    expect(typeInput.getAttribute('autocomplete')).toBe('off');
    expect(companyInput.getAttribute('autocomplete')).toBe('off');

    await act(async () => {
      typeInput.focus();
    });
    await flush();

    if (!container.textContent.includes('Voucher Type Suggestions')) {
      const suggestionsBtn = [...container.querySelectorAll('button')].find((b) => b.textContent.includes('Suggestions ('));
      await act(async () => {
        suggestionsBtn.click();
      });
      await flush();
    }

    expect(container.textContent).toContain('Voucher Type Suggestions');
    expect(container.textContent).toContain('General Journal');
  });
});
