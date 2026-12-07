import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api, authStore } from '../services/api';
import settingsStorage from '../utils/settingsStorage';
import { formatAmount, formatMoney } from '../utils/money';
import { formatCurrency } from '../features/dashboard/utils/formatCurrency';
import { buildShareMessage } from '../utils/invoiceShare';
import { reminderFromTemplate } from '../features/dashboard/components/PaymentReminderModal';
import { clampTimeoutMinutes, isIdleExpired } from '../hooks/useIdleTimeout';
import { useFirmSetting } from '../hooks/useFirmSettings';
import { displayValue, humanizeKey } from '../components/views/settings/SettingsHistoryDialog';

vi.mock('../services/settingsApi', () => ({
  fetchSettingsHistory: vi.fn(async () => ({
    content: [
      {
        id: 'a1',
        namespace: 'app',
        key: 'decimalPlaces',
        action: 'UPDATED',
        oldValue: 2,
        newValue: 3,
        changedByName: 'Priya Admin',
        changedAt: '2026-11-24T10:15:00Z',
      },
      { id: 'a2', namespace: 'thermal', key: null, action: 'RESET', changedByName: 'Priya Admin', changedAt: '2026-11-24T09:00:00Z' },
    ],
    page: 0,
    size: 50,
    totalElements: 2,
    totalPages: 1,
    last: true,
  })),
}));

const FIRM = '33333333-3333-4333-8333-333333333333';

function fakeBackend() {
  const db = {};
  const doc = (firm) => (db[firm] ||= {});
  return {
    db,
    getAll: vi.fn(async (firm) => {
      const namespaces = {};
      const versions = {};
      Object.entries(doc(firm)).forEach(([ns, v]) => {
        namespaces[ns] = v;
        versions[ns] = 1;
      });
      return { businessId: firm, namespaces, versions, userPreferences: {}, passcodeSet: false };
    }),
    patch: vi.fn(async (ns, settings, firm) => {
      const next = { ...(doc(firm)[ns] || {}) };
      Object.entries(settings).forEach(([k, v]) => (v === null ? delete next[k] : (next[k] = v)));
      doc(firm)[ns] = next;
      return { settings: next, version: 1 };
    }),
    replace: vi.fn(async (ns, settings, firm) => {
      doc(firm)[ns] = settings;
      return { settings, version: 1 };
    }),
    reset: vi.fn(async (ns, firm) => {
      delete doc(firm)[ns];
    }),
    patchPreferences: vi.fn(async () => ({})),
  };
}

let backend;
let mounted = [];

/** Renders into a detached-from-test container (this repo does not use Testing Library). */
async function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(element);
  });
  mounted.push({ root, container });
  return container;
}

async function settle() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sessionStorage.setItem('taxzilla_active_firm_id', FIRM);
  backend = fakeBackend();
  vi.spyOn(authStore, 'getToken').mockReturnValue('test-token');
  Object.entries(backend).forEach(([k, fn]) => {
    if (typeof fn === 'function') vi.spyOn(api.firmSettings, k).mockImplementation(fn);
  });
});

afterEach(async () => {
  for (const { root, container } of mounted) {
    act(() => root.unmount());
    container.remove();
  }
  mounted = [];
  await settingsStorage.flushNow();
  vi.restoreAllMocks();
});

describe('Money display follows Settings ▸ General (currency, decimal places)', () => {
  it('uses the firm decimal places and currency symbol', () => {
    expect(formatMoney(1234567.891, { settings: { decimalPlaces: 2, currency: '₹' } })).toBe('₹12,34,567.89');
    expect(formatMoney(1234567.891, { settings: { decimalPlaces: 0, currency: '₹' } })).toBe('₹12,34,568');
    expect(formatMoney(-5.5, { settings: { decimalPlaces: 3, currency: '$' } })).toBe('-$5.500');
    expect(formatAmount('abc', { settings: { decimalPlaces: 2 } })).toBe('0.00');
  });

  it('dashboard amounts change when the firm changes its decimal places', () => {
    expect(formatCurrency(10)).toBe('₹10.00');
    settingsStorage.updateSettings({ decimalPlaces: 0, currency: 'Rs.' });
    expect(formatCurrency(10.4)).toBe('Rs.10');
    settingsStorage.updateSettings({ decimalPlaces: 2, currency: '₹' });
  });
});

describe('Share message follows Settings ▸ Transaction Message', () => {
  const row = { party: 'Apex Traders', docNo: 'INV-7', date: '24/11/2026', total: 1180, balance: 180 };

  it('adds the configured header and footer with placeholders filled', () => {
    const settings = {
      decimalPlaces: 2,
      currency: '₹',
      txnMsgTemplates: { 'Sales Transaction': { header: 'Greetings from {firm_name}', footer: 'Thanks, {party_name}!' } },
    };
    const msg = buildShareMessage(row, { settings, firmName: 'Stark Retail' });
    expect(msg.split('\n')[0]).toBe('Greetings from Stark Retail');
    expect(msg).toContain('Balance due: ₹ 180.00.');
    expect(msg.trim().endsWith('Thanks, Apex Traders!')).toBe(true);
  });

  it('never sends a half-filled line or the product name as the firm', () => {
    const settings = { txnMsgHeader: 'Greetings from {firm_name}', txnMsgFooter: 'Thank you.' };
    const msg = buildShareMessage(row, { settings, firmName: 'Taxzilla Accounts' });
    expect(msg).not.toContain('{firm_name}');
    expect(msg).not.toContain('Taxzilla Accounts');
    expect(msg).toContain('Thank you.');
  });
});

describe('Payment reminder follows Settings ▸ Party', () => {
  const invoice = { partyName: 'Apex Traders', number: 'INV-9', balance: 4490, dueDate: '2026-11-01' };

  it('uses the firm template', () => {
    const text = reminderFromTemplate(
      invoice,
      { enablePaymentReminder: true, decimalPlaces: 2, partyReminderTemplate: 'Dear {party_name}, ₹{due_amount} is due to {firm_name}.' },
      'Stark Retail'
    );
    expect(text).toBe('Dear Apex Traders, ₹4,490.00 is due to Stark Retail.');
  });

  it('falls back to the built-in text when reminders are off or a placeholder cannot be filled', () => {
    const tpl = 'Dear {party_name}, pay {firm_name}.';
    expect(reminderFromTemplate(invoice, { enablePaymentReminder: false, partyReminderTemplate: tpl }, 'X')).toBeNull();
    expect(reminderFromTemplate(invoice, { enablePaymentReminder: true, partyReminderTemplate: tpl }, 'Taxzilla Accounts')).toBeNull();
  });
});

describe('Platform session timeout', () => {
  it('signs out only after the configured idle time (including 24h default)', () => {
    const now = Date.UTC(2026, 10, 25, 12, 0, 0);
    expect(isIdleExpired(now, now - 29 * 60_000, 30)).toBe(false);
    expect(isIdleExpired(now, now - 31 * 60_000, 30)).toBe(true);
    expect(isIdleExpired(now, now - 30 * 60_000, 1440)).toBe(false);
    expect(isIdleExpired(now, now - 60 * 60_000, 1440)).toBe(false);
    expect(isIdleExpired(now, now - 12 * 60 * 60_000, 1440)).toBe(false);
    expect(isIdleExpired(now, now - 23 * 60 * 60_000, 1440)).toBe(false);
    expect(isIdleExpired(now, now - 24 * 60 * 60_000, 1440)).toBe(true);
    expect(isIdleExpired(now, 0, 1440)).toBe(false); // no activity recorded yet
  });

  it('keeps the timeout inside the platform limits (5–1440 minutes) and defaults to 1440', () => {
    expect(clampTimeoutMinutes(1)).toBe(5);
    expect(clampTimeoutMinutes('90')).toBe(90);
    expect(clampTimeoutMinutes(99999)).toBe(1440);
    expect(clampTimeoutMinutes('x')).toBe(1440);
  });
});

describe('Settings sync across screens and sessions', () => {
  function Probe() {
    const places = useFirmSetting('decimalPlaces', 2);
    return <span data-testid="places">{String(places)}</span>;
  }

  it('a screen using useFirmSetting updates as soon as the setting is saved', async () => {
    const el = await mount(<Probe />);
    expect(el.querySelector('[data-testid="places"]').textContent).toBe('2');
    await act(async () => {
      settingsStorage.updateSetting('decimalPlaces', 3);
    });
    expect(el.querySelector('[data-testid="places"]').textContent).toBe('3');
  });

  it('a reset made by another user is not undone by this browser re-uploading its cache', async () => {
    await settingsStorage.hydrate(FIRM, { force: true });
    settingsStorage.updateSetting('currency', '$');
    await settingsStorage.flushNow();
    expect(backend.db[FIRM].app.currency).toBe('$');

    // Another admin resets the general settings on the server.
    delete backend.db[FIRM].app;
    backend.replace.mockClear();

    await settingsStorage.hydrate(FIRM, { force: true });
    expect(backend.replace).not.toHaveBeenCalled();
    expect(settingsStorage.getSetting('currency')).toBe('₹');
  });
});

describe('Settings change history dialog', () => {
  it('labels keys and values for people, not as raw JSON', () => {
    expect(humanizeKey('printCompanyLogo')).toBe('Print company logo');
    expect(humanizeKey('global.header.showLogo')).toBe('Global › header › show logo');
    expect(displayValue(true)).toBe('On');
    expect(displayValue({ summary: 'image/png (34 KB)', bytes: 34000 })).toBe('image/png (34 KB)');
    expect(displayValue(null)).toBe('—');
  });

  it('shows who changed what, from what to what', async () => {
    const { default: SettingsHistoryDialog } = await import('../components/views/settings/SettingsHistoryDialog');
    const el = await mount(<SettingsHistoryDialog open onClose={() => {}} firmId={FIRM} />);
    await settle();
    const text = el.textContent;
    expect(text).toContain('Decimal places');
    expect(text.match(/Priya Admin/g)).toHaveLength(2);
    expect(el.querySelector('tbody tr td:last-child').textContent).toMatch(/2\s*→\s*3/);
    expect(text).toContain('Reset section to defaults');
  });
});

describe('Party additional fields follow Settings ▸ Party', () => {
  it('shows only the fields the firm enabled', async () => {
    settingsStorage.updateSettings({ partyField_1: true, partyField_1_name: 'Contact Person', partyField_2: false, partyField_2_name: 'PAN Number' });
    const { default: PartyModalDialog } = await import('../components/views/parties/PartyModalDialog');
    const el = await mount(
      <PartyModalDialog isOpen onClose={() => {}} formData={{ name: '' }} setFormData={() => {}} onSave={() => {}} />
    );
    const tab = [...el.querySelectorAll('button')].find((b) => /additional fields/i.test(b.textContent));
    await act(async () => {
      tab.click();
    });
    expect(el.querySelector('input[placeholder="Contact Person"]')).not.toBeNull();
    expect(el.querySelector('input[placeholder="PAN Number"]')).toBeNull();
  });
});

describe('Item grid follows Settings ▸ Transaction / Taxes / Item', () => {
  const rows = [{ id: 1, item: 'Widget', qty: '5', pricePerUnit: '100.00', amount: '500.00', hsnSac: '7323' }];

  it('Quick Entry: Enter in the last row adds a row (used to throw "index is not defined")', async () => {
    settingsStorage.updateSettings({ quickEntry: true });
    const { default: TransactionGrid } = await import('../components/common/TransactionGrid');
    const setRows = vi.fn();
    const el = await mount(<TransactionGrid rows={rows} setRows={setRows} handleRowChange={() => {}} />);
    const qty = el.querySelector('input[type="number"][value="5"]');
    const errors = [];
    const onError = (e) => errors.push(e.error || e.message);
    window.addEventListener('error', onError);
    await act(async () => {
      qty.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    window.removeEventListener('error', onError);
    expect(errors).toEqual([]);
    expect(setRows).toHaveBeenCalled();
  });

  it('HSN/SAC column exists only while Taxes ▸ HSN/SAC is enabled', async () => {
    const { default: TransactionGrid } = await import('../components/common/TransactionGrid');
    settingsStorage.updateSettings({ enableHsnSac: true });
    let el = await mount(<TransactionGrid rows={rows} setRows={() => {}} handleRowChange={() => {}} />);
    expect(el.textContent).toContain('HSN CODE');
    settingsStorage.updateSettings({ enableHsnSac: false });
    el = await mount(<TransactionGrid rows={rows} setRows={() => {}} handleRowChange={() => {}} />);
    expect(el.textContent).not.toContain('HSN CODE');
    expect(el.querySelector('input[value="7323"]')).toBeNull();
  });
});
