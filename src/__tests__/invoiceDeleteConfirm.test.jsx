import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationProvider } from '../context/NotificationContext';
import { buildInvoiceDeleteConfirm, confirmInvoiceDelete, RENUMBER_NOTICE } from '../utils/invoiceDeleteConfirm';
import settingsStorage, { DEFAULT_SETTINGS } from '../utils/settingsStorage';

const row = { id: '1', docNo: 'INV-003', party: 'Ravi Traders', date: '03/11/2099', dueDate: '30/11/2099', total: 1180, balance: 1180, received: 0, status: 'Unpaid' };

describe('Delete Invoice confirmation', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  afterEach(() => vi.restoreAllMocks());

  it('is off by default and the renumbering notice appears only when it is on', () => {
    expect(DEFAULT_SETTINGS.autoRenumberAfterDraftDeletion).toBe(false);
    expect(buildInvoiceDeleteConfirm(row, false).notice).not.toContain(RENUMBER_NOTICE);
    expect(buildInvoiceDeleteConfirm(row, true).notice).toContain(RENUMBER_NOTICE);
    settingsStorage.updateSetting('autoRenumberAfterDraftDeletion', true);
    expect(buildInvoiceDeleteConfirm(row).notice).toContain(RENUMBER_NOTICE);
  });

  it('shows number, customer, date, total and status; Cancel resolves false, Confirm Delete resolves true', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<NotificationProvider><div /></NotificationProvider>); });
    const press = async (label) => {
      const button = [...host.querySelectorAll('button')].find((b) => b.textContent.trim() === label);
      await act(async () => { button.click(); });
    };
    let answer;
    const ask = async () => { await act(async () => { confirmInvoiceDelete(row).then((v) => { answer = v; }); }); };

    await ask();
    for (const text of ['Delete Invoice?', 'Are you sure you want to delete invoice INV-003? This action cannot be undone.',
      'Ravi Traders', '03/11/2099', '₹ 1,180.00', 'Unpaid']) expect(host.textContent).toContain(text);
    expect(answer).toBeUndefined();
    await press('Cancel');
    expect(answer).toBe(false);
    expect(host.textContent).not.toContain('Delete Invoice?');

    await ask();
    await press('Confirm Delete');
    expect(answer).toBe(true);
    await act(async () => { root.unmount(); });
    host.remove();
  });
});
