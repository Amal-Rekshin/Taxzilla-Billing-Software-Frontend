import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    default: {
      ...actual.default,
      sales: { ...actual.default.sales, createInvoice: vi.fn(), createChallan: vi.fn() },
      purchases: { ...actual.default.purchases, createBill: vi.fn() },
    },
    authStore: {
      getToken: vi.fn().mockReturnValue('t'),
      getBusinessId: vi.fn().mockReturnValue('biz'),
      getUser: vi.fn().mockReturnValue({ id: 'u', accountType: 'ADMIN', roleId: 'ROLE_ADMIN' }),
      setToken: vi.fn(), setBusinessId: vi.fn(), setUser: vi.fn(), clear: vi.fn(),
    },
  };
});

import api from '../services/api';
import partiesStorage from '../utils/partiesStorage';
import salesStorage, { mapFrontendVoucherToBackend } from '../utils/salesStorage';
import { NotificationProvider } from '../context/NotificationContext';
import {
  PARTY_MESSAGES,
  PartySelectionError,
  cleanPartyName,
  isPartySelectionError,
  notifyPartyError,
  partyErrorMessage,
  partyKindFor,
  requireParty,
  validatePartySelection,
} from '../utils/partyValidation';

const APEX = { id: '11111111-1111-4111-8111-111111111111', name: 'Apex Retailers' };
const VENDOR = { id: '22222222-2222-4222-8222-222222222222', name: 'Steel Supplies' };
const GONE = { id: '33333333-3333-4333-8333-333333333333', name: 'Closed Account', deletedAt: '2026-11-01T00:00:00Z' };
const PARTIES = [APEX, VENDOR, GONE];
const UNKNOWN_ID = '99999999-9999-4999-8999-999999999999';

describe('validatePartySelection: the rules every form uses', () => {
  it.each([
    ['empty', ''],
    ['null', null],
    ['undefined', undefined],
    ['blank', '   '],
    ['"Cash Sale" placeholder', 'Cash Sale'],
    ['"Walk-in Customer" placeholder', 'Walk-in Customer'],
    ['"Unknown Customer" placeholder', 'Unknown Customer'],
    ['"Default Party" placeholder', 'Default Party'],
    ['"Customer" label', 'Customer'],
  ])('nothing selected (%s) -> "select a customer"', (_label, value) => {
    const r = validatePartySelection({ partyId: null, partyName: value, kind: 'customer', parties: PARTIES });
    expect(r).toMatchObject({ ok: false, code: 'PARTY_REQUIRED', message: PARTY_MESSAGES.customerMissing });
  });

  it('purchases and payments use the party wording', () => {
    expect(validatePartySelection({ partyName: '', kind: 'party', parties: PARTIES }).message).toBe(PARTY_MESSAGES.partyMissing);
    expect(validatePartySelection({ partyName: 'Nobody', kind: 'party', parties: PARTIES }).message).toBe(PARTY_MESSAGES.partyInvalid);
  });

  it('a malformed id, an id not in this firm and a deleted party are invalid', () => {
    expect(validatePartySelection({ partyId: 'pty-123', parties: PARTIES })).toMatchObject({ ok: false, message: PARTY_MESSAGES.customerInvalid });
    expect(validatePartySelection({ partyId: UNKNOWN_ID, partyName: 'Apex Retailers', parties: PARTIES })).toMatchObject({ ok: false, code: 'PARTY_INVALID' });
    expect(validatePartySelection({ partyId: GONE.id, parties: PARTIES })).toMatchObject({ ok: false, code: 'PARTY_INVALID' });
    expect(validatePartySelection({ partyName: 'Closed Account', parties: PARTIES })).toMatchObject({ ok: false, code: 'PARTY_INVALID' });
  });

  it('a manual selection is kept exactly; the name shown is the party\'s own', () => {
    expect(validatePartySelection({ partyId: APEX.id, partyName: 'typed text', parties: PARTIES }))
      .toEqual({ ok: true, partyId: APEX.id, partyName: 'Apex Retailers', isNew: false });
  });

  it('typed text resolves only to an exact (case-insensitive) existing name, never to a partial match', () => {
    expect(validatePartySelection({ partyName: '  apex retailers ', parties: PARTIES })).toMatchObject({ ok: true, partyId: APEX.id });
    expect(validatePartySelection({ partyName: 'Apex', parties: PARTIES })).toMatchObject({ ok: false, code: 'PARTY_INVALID' });
  });

  it('a new typed name is accepted only where the form creates the party (allowNewName)', () => {
    expect(validatePartySelection({ partyName: 'New Buyer', allowNewName: true, parties: PARTIES }))
      .toEqual({ ok: true, partyId: null, partyName: 'New Buyer', isNew: true });
    expect(validatePartySelection({ partyName: 'Cash Sale', allowNewName: true, parties: PARTIES }).ok).toBe(false);
  });

  it('no customers loaded (empty API list): nothing is picked automatically; a typed name is not valid', () => {
    expect(validatePartySelection({ partyName: '', parties: [] }).code).toBe('PARTY_REQUIRED');
    expect(validatePartySelection({ partyName: 'Apex Retailers', parties: [] }).code).toBe('PARTY_INVALID');
    // An explicit id is passed on; the server verifies it belongs to the firm.
    expect(validatePartySelection({ partyId: APEX.id, parties: [] })).toMatchObject({ ok: true, partyId: APEX.id });
  });

  it('never picks the first party of the list', () => {
    const r = validatePartySelection({ partyId: '', partyName: '', parties: PARTIES });
    expect(r.ok).toBe(false);
    expect(r.partyId).toBeUndefined();
  });

  it('helpers', () => {
    expect(cleanPartyName('Walk-in Customer')).toBe('');
    expect(cleanPartyName(' Ravi ')).toBe('Ravi');
    expect(partyKindFor('SALE_INVOICE')).toBe('customer');
    expect(partyKindFor('DELIVERY_CHALLAN')).toBe('customer');
    expect(partyKindFor('PURCHASE_BILL')).toBe('party');
    expect(partyKindFor('PAYMENT_IN')).toBe('party');
  });
});

describe('Shared save mapping: no party is ever invented', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    partiesStorage.saveParties(PARTIES.map((p) => ({ ...p })));
    salesStorage.setSaleInvoices([]);
  });

  it('a sale without a customer is refused with the customer message (no "Cash Sale")', () => {
    for (const party of [undefined, '', 'Cash Sale', 'Walk-in Customer']) {
      let err;
      try {
        mapFrontendVoucherToBackend({ docNo: 'INV-1', party, rows: [] });
      } catch (e) {
        err = e;
      }
      expect(err).toBeInstanceOf(PartySelectionError);
      expect(err.message).toBe(PARTY_MESSAGES.customerMissing);
    }
  });

  it('a purchase bill without a party is refused with the party message', () => {
    expect(() => mapFrontendVoucherToBackend({ billNo: 'PUR-1', type: 'Purchase Bill', partyName: '', rows: [] }))
      .toThrow(PARTY_MESSAGES.partyMissing);
  });

  it('a typed name that is not a party of this firm is refused as invalid', () => {
    expect(() => mapFrontendVoucherToBackend({ docNo: 'INV-1', party: 'Somebody Else', rows: [] }))
      .toThrow(PARTY_MESSAGES.customerInvalid);
  });

  it('an existing party typed by name, or picked, is sent as that party', () => {
    expect(mapFrontendVoucherToBackend({ docNo: 'INV-1', party: 'Apex Retailers', rows: [] }).partyId).toBe(APEX.id);
    const picked = mapFrontendVoucherToBackend({ docNo: 'INV-1', party: 'Apex Retailers', partyId: APEX.id, rows: [] });
    expect(picked).toMatchObject({ partyId: APEX.id, partyName: 'Apex Retailers' });
  });

  it('a new document without a party never reaches the server and nothing is added to the list', async () => {
    await expect(salesStorage.saveSaleInvoice({ id: 1, isNewDocument: true, docNo: 'INV-9', party: '', rows: [] }))
      .rejects.toThrow(PARTY_MESSAGES.customerMissing);
    await expect(salesStorage.savePurchaseBill({ id: 2, isNewDocument: true, billNo: 'PUR-9', partyName: '', rows: [] }))
      .rejects.toThrow(PARTY_MESSAGES.partyMissing);
    expect(api.sales.createInvoice).not.toHaveBeenCalled();
    expect(api.purchases.createBill).not.toHaveBeenCalled();
    expect(salesStorage.getAllSaleInvoices()).toHaveLength(0);
  });

  it('server 400 party messages are recognised so forms show the toast instead of an alert', () => {
    const serverErr = new Error('Please select a valid customer.');
    expect(isPartySelectionError(serverErr)).toBe(true);
    expect(partyErrorMessage(serverErr)).toBe(PARTY_MESSAGES.customerInvalid);
    expect(isPartySelectionError(new Error('DUPLICATE_DOCUMENT_NUMBER: taken'))).toBe(false);
  });
});

describe('Error display: toast + focus, form kept', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows one error toast (duplicates suppressed), focuses the party field and keeps the typed data', async () => {
    await act(async () => {
      root.render(
        <NotificationProvider>
          <form>
            <input data-party-field="customer" defaultValue="" />
            <input name="amount" defaultValue="250" />
          </form>
        </NotificationProvider>
      );
    });
    const field = container.querySelector('[data-party-field]');
    const amount = container.querySelector('[name="amount"]');

    await act(async () => {
      expect(requireParty({ partyName: '', kind: 'customer', parties: PARTIES }).ok).toBe(false);
      expect(requireParty({ partyName: '', kind: 'customer', parties: PARTIES }).ok).toBe(false);
    });

    const toasts = Array.from(document.body.querySelectorAll('*'))
      .filter((el) => el.children.length === 0 && el.textContent === PARTY_MESSAGES.customerMissing);
    expect(toasts).toHaveLength(1);
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(amount.value).toBe('250');

    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect(field.hasAttribute('aria-invalid')).toBe(false);
  });

  it('dispatches an error-type toast event', () => {
    const seen = vi.fn();
    window.addEventListener('taxzilla:toast', seen);
    notifyPartyError(PARTY_MESSAGES.partyInvalid);
    window.removeEventListener('taxzilla:toast', seen);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0].detail).toMatchObject({ message: PARTY_MESSAGES.partyInvalid, type: 'error' });
  });
});
