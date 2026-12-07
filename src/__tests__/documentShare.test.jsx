// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DocumentShareDialog from '../components/common/DocumentShareDialog';
import api, { authStore } from '../services/api';
import {
  contactFieldFor,
  describeShareStatus,
  normalizeMessageChannel,
  shareError,
  shareOnWhatsapp,
  shareTypeFor,
} from '../utils/documentShare';
import partiesStorage from '../utils/partiesStorage';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const INV = '5b9e1c2d-4f5a-4b6c-8d7e-9f0a1b2c3d4e';
const PARTY = '7a1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f';

const context = (party = {}, over = {}) => ({
  document: { documentType: 'SALE_INVOICE', documentLabel: 'Sale Invoice', documentId: INV, documentNumber: 'INV-0001', totalAmount: 47, outstandingBalance: 47, firmName: 'Taxzilla Firm' },
  party: { partyId: PARTY, partyName: 'Guna', partyType: 'CUSTOMER', email: 'guna@example.com', emailValid: true, phone: '9876543210', whatsappNumber: '919876543210', phoneValid: true, ...party },
  preferredChannel: 'EMAIL',
  emailSubject: 'Sale Invoice INV-0001 from Taxzilla Firm',
  emailPreview: 'Dear Guna,\n\nPlease find your Sale Invoice INV-0001.\n\nTotal Amount: ₹47.00\nOutstanding Balance: ₹47.00',
  whatsappPreview: 'Hello Guna,\n\nYour Sale Invoice INV-0001 has been generated.',
  recentShares: [],
  ...over,
});

const httpError = (status, message) => Object.assign(new Error('friendly text'), { status, data: { message } });

describe('documentShare helpers', () => {
  it('maps every list type and backend type to the share API type', () => {
    expect(shareTypeFor('sale', {})).toBe('sale-invoice');
    expect(shareTypeFor('estimate')).toBe('estimate');
    expect(shareTypeFor('proforma')).toBe('proforma');
    expect(shareTypeFor('sale-order')).toBe('sale-order');
    expect(shareTypeFor('challan')).toBe('delivery-challan');
    expect(shareTypeFor('sale-return')).toBe('credit-note');
    expect(shareTypeFor('purchase')).toBe('purchase-bill');
    expect(shareTypeFor('purchase-order')).toBe('purchase-order');
    expect(shareTypeFor(null, { backendType: 'PURCHASE_RETURN' })).toBe('debit-note');
    expect(shareTypeFor('payment-in')).toBe('payment-in');
    expect(shareTypeFor('payment-out')).toBe('payment-out');
    expect(shareTypeFor('sale', { rawType: 'SALE_RETURN' })).toBe('credit-note'); // the row's own type wins
    expect(shareTypeFor('expense')).toBeNull();
    expect(shareTypeFor('jobwork')).toBeNull();
  });

  it('reads the preferred channel, mapping the retired SMS gateway to WhatsApp', () => {
    expect(normalizeMessageChannel('email')).toBe('email');
    expect(normalizeMessageChannel('whatsapp')).toBe('whatsapp');
    expect(normalizeMessageChannel('taxzilla')).toBe('whatsapp');
    expect(normalizeMessageChannel(undefined)).toBe('email');
  });

  it('keeps the server explanation and its code, not a generic message', () => {
    expect(shareError(httpError(422, 'PARTY_EMAIL_MISSING: Guna has no email address.'))).toMatchObject({
      code: 'PARTY_EMAIL_MISSING', message: 'Guna has no email address.',
    });
    expect(shareError(httpError(500, 'PDF_GENERATION_FAILED: The Sale Invoice PDF could not be generated, so nothing was shared.')).code)
      .toBe('PDF_GENERATION_FAILED');
    expect(shareError(httpError(403, 'Forbidden')).code).toBe('FORBIDDEN');
    expect(contactFieldFor('PARTY_PHONE_INVALID')).toBe('phone');
    expect(contactFieldFor('PDF_GENERATION_FAILED')).toBeNull();
  });

  it('never describes a WhatsApp share as delivered', () => {
    for (const status of ['PREPARED', 'WINDOW_OPENED', 'POPUP_BLOCKED']) {
      expect(describeShareStatus({ status, recipient: '+919876543210' }).text).not.toMatch(/delivered(?! )|sent\b/i);
    }
    expect(describeShareStatus({ status: 'WINDOW_OPENED' }).text).toContain('cannot confirm delivery');
    expect(describeShareStatus({ status: 'SENT', recipient: 'guna@example.com' }).text).toBe('Email sent to guna@example.com.');
  });

  it('opens the window inside the click, then points it at wa.me and records OPENED', async () => {
    const win = { location: { href: '' }, close: vi.fn(), opener: 'x' };
    const open = vi.fn(() => win);
    vi.spyOn(api.documentShare, 'whatsapp').mockResolvedValue({ event: { id: 'e1', status: 'PREPARED' }, whatsappUrl: 'https://wa.me/919876543210?text=Hello%20Guna' });
    const outcome = vi.spyOn(api.documentShare, 'outcome').mockResolvedValue({ id: 'e1', status: 'WINDOW_OPENED' });
    const { result, blocked } = await shareOnWhatsapp('sale-invoice', INV, { open });
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(win.opener).toBeNull();
    expect(win.location.href).toBe('https://wa.me/919876543210?text=Hello%20Guna');
    expect(blocked).toBe(false);
    expect(outcome).toHaveBeenCalledWith('sale-invoice', INV, 'e1', 'OPENED');
    expect(result.event.status).toBe('WINDOW_OPENED');
  });

  it('reports a blocked pop-up and closes the blank window when the server refuses', async () => {
    vi.spyOn(api.documentShare, 'whatsapp').mockResolvedValue({ event: { id: 'e2' }, whatsappUrl: 'https://wa.me/1' });
    const outcome = vi.spyOn(api.documentShare, 'outcome').mockResolvedValue({ id: 'e2', status: 'POPUP_BLOCKED' });
    const r = await shareOnWhatsapp('sale-invoice', INV, { open: () => null });
    expect(r.blocked).toBe(true);
    expect(outcome).toHaveBeenCalledWith('sale-invoice', INV, 'e2', 'BLOCKED');

    const win = { location: { href: '' }, close: vi.fn() };
    vi.spyOn(api.documentShare, 'whatsapp').mockRejectedValue(httpError(422, 'PARTY_PHONE_MISSING: Guna has no mobile number.'));
    await expect(shareOnWhatsapp('sale-invoice', INV, { open: () => win })).rejects.toBeTruthy();
    expect(win.close).toHaveBeenCalled();
  });
});

describe('DocumentShareDialog', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.spyOn(authStore, 'isAuthenticated').mockReturnValue(true);
    vi.spyOn(authStore, 'hasBusiness').mockReturnValue(true);
    vi.spyOn(authStore, 'getBusinessId').mockReturnValue('0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
  });

  const flush = async () => {
    for (let i = 0; i < 6; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      await act(async () => { await Promise.resolve(); });
    }
  };
  const q = (sel) => document.body.querySelector(sel);

  it('shows the party email from the server, sends through the API and reports the real status', async () => {
    const ctx = vi.spyOn(api.documentShare, 'context').mockResolvedValue(context());
    const send = vi.spyOn(api.documentShare, 'email').mockResolvedValue({ event: { id: 'ev1', status: 'SENT', recipient: 'guna@example.com' } });
    act(() => root.render(<DocumentShareDialog open shareType="sale-invoice" documentId={INV} onClose={() => {}} />));
    await flush();

    expect(ctx).toHaveBeenCalledWith('sale-invoice', INV);
    expect(q('[data-testid="share-recipient"]').textContent).toContain('guna@example.com');
    expect(q('[data-testid="share-preview"]').textContent).toContain('Outstanding Balance: ₹47.00');
    expect(document.body.textContent).toContain('Subject: Sale Invoice INV-0001 from Taxzilla Firm');

    await act(async () => q('[data-testid="share-submit"]').click());
    await flush();
    expect(send).toHaveBeenCalledWith('sale-invoice', INV);
    expect(q('[data-testid="share-status"]').textContent).toBe('Email sent to guna@example.com.');
  });

  it('follows the firm preference (WhatsApp) and shows the normalized number', async () => {
    vi.spyOn(api.documentShare, 'context').mockResolvedValue(context({}, { preferredChannel: 'WHATSAPP' }));
    act(() => root.render(<DocumentShareDialog open shareType="sale-invoice" documentId={INV} onClose={() => {}} />));
    await flush();
    expect(q('[data-testid="share-recipient"]').textContent).toContain('9876543210 → +919876543210');
    expect(q('[data-testid="share-submit"]').textContent).toBe('Share on WhatsApp');
  });

  it('blocks sharing to a missing email and lets the user update the party, then uses the saved address', async () => {
    const ctx = vi.spyOn(api.documentShare, 'context')
      .mockResolvedValueOnce(context({ email: null, emailValid: false }))
      .mockResolvedValue(context({ email: 'guna.new@example.com', emailValid: true }));
    vi.spyOn(partiesStorage, 'getParties').mockReturnValue([]);
    const update = vi.spyOn(api.parties, 'update').mockResolvedValue({ id: PARTY, email: 'guna.new@example.com' });
    act(() => root.render(<DocumentShareDialog open shareType="sale-invoice" documentId={INV} initialChannel="email" onClose={() => {}} />));
    await flush();

    expect(q('[data-testid="share-recipient"]').textContent).toContain('No email address saved');
    expect(q('[data-testid="share-submit"]').disabled).toBe(true);

    const edit = [...document.body.querySelectorAll('button')].find((b) => b.textContent.includes('Update party details'));
    await act(async () => edit.click());
    const input = q('input[aria-label="Party email address"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'not-an-email');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const save = [...document.body.querySelectorAll('button')].find((b) => b.textContent === 'Save');
    await act(async () => save.click());
    expect(update).not.toHaveBeenCalled();
    expect(q('[data-testid="share-error"]').textContent).toContain('valid email address');

    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'guna.new@example.com');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => save.click());
    await flush();
    expect(update).toHaveBeenCalledWith(PARTY, { email: 'guna.new@example.com' });
    expect(ctx).toHaveBeenCalledTimes(2); // reloaded from the server, not patched locally
    expect(q('[data-testid="share-recipient"]').textContent).toContain('guna.new@example.com');
    expect(q('[data-testid="share-submit"]').disabled).toBe(false);
  });

  it('shows the server reason when sharing fails (e.g. PDF generation), never a silent failure', async () => {
    vi.spyOn(api.documentShare, 'context').mockResolvedValue(context());
    vi.spyOn(api.documentShare, 'email').mockRejectedValue(httpError(500, 'PDF_GENERATION_FAILED: The Sale Invoice PDF could not be generated, so nothing was shared.'));
    act(() => root.render(<DocumentShareDialog open shareType="sale-invoice" documentId={INV} onClose={() => {}} />));
    await flush();
    await act(async () => q('[data-testid="share-submit"]').click());
    await flush();
    expect(q('[data-testid="share-error"]').textContent).toContain('could not be generated, so nothing was shared');
  });

  it('a document of another firm (404) or without a party is explained', async () => {
    vi.spyOn(api.documentShare, 'context').mockRejectedValue(httpError(422, 'PARTY_NOT_LINKED: This Sale Invoice is not linked to a saved party.'));
    act(() => root.render(<DocumentShareDialog open shareType="sale-invoice" documentId={INV} onClose={() => {}} />));
    await flush();
    expect(document.body.textContent).toContain('This Sale Invoice is not linked to a saved party.');
  });
});
