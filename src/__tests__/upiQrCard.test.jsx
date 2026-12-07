import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  default: { accounts: { upiQr: vi.fn() } },
}));
vi.mock('../utils/accountsStorage', () => ({
  default: {
    getCachedUpiQrImage: vi.fn(() => null),
    loadUpiQrImageDataUrl: vi.fn(async () => 'data:image/png;base64,QUJD'),
    uploadUpiQrImage: vi.fn(async () => ({})),
    removeUpiQrImage: vi.fn(async () => ({})),
    setUpiQrSource: vi.fn(async () => ({})),
  },
}));
vi.mock('../hooks/useFirmSettings', () => ({ useCurrencySymbol: () => '₹' }));

import api from '../services/api';
import accountsStorage from '../utils/accountsStorage';
import UpiQrCard from '../components/views/cashbank/UpiQrCard';
import { upiQrFileName } from '../utils/upiQr';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const ID = '11111111-1111-1111-1111-111111111111';
const account = (over = {}) => ({
  id: ID,
  name: 'HDFC Current',
  bank: 'HDFC Bank',
  type: 'BANK',
  upiId: 'shop@okhdfcbank',
  upiPayeeName: '',
  upiQrSource: 'GENERATED',
  upiQrImageId: null,
  ...over,
});

// React Query notifies observers on a macrotask, so yield to timers, not just microtasks.
const flush = async () => {
  for (let i = 0; i < 3; i++) {
    // eslint-disable-next-line no-await-in-loop
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
};

describe('UpiQrCard', () => {
  let container;
  let root;
  let qc;

  const render = async (props) => {
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <UpiQrCard showToast={vi.fn()} {...props} />
        </QueryClientProvider>
      );
    });
    await flush();
  };

  beforeEach(() => {
    vi.clearAllMocks();
    qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
  });

  it('shows the empty state with a button that opens the edit modal', async () => {
    const onEditAccount = vi.fn();
    await render({ account: account({ upiId: '' }), onEditAccount });

    expect(container.textContent).toContain('Add a UPI ID to generate a QR code');
    const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Add UPI ID');
    await act(async () => btn.click());
    expect(onEditAccount).toHaveBeenCalledWith(expect.objectContaining({ id: ID }));
    expect(api.accounts.upiQr).not.toHaveBeenCalled();
  });

  it('shows a skeleton while loading, then a scannable-size QR from the backend link', async () => {
    let resolve;
    api.accounts.upiQr.mockReturnValue(new Promise((r) => { resolve = r; }));
    await render({ account: account() });
    expect(container.querySelector('[data-testid="upi-qr-skeleton"]')).not.toBeNull();

    await act(async () => resolve({ upiLink: 'upi://pay?pa=shop@okhdfcbank&pn=Acme&cu=INR', upiId: 'shop@okhdfcbank', payeeName: 'Acme' }));
    await flush();

    const svg = container.querySelector('svg[data-upi-qr]');
    expect(svg).not.toBeNull();
    expect(svg.getAttribute('width')).toBe('220');
    expect(container.textContent).toContain('shop@okhdfcbank');
    expect(container.textContent).toContain('Acme');
    expect(container.textContent).toContain('Accepted Here');
    expect(container.textContent).toContain('BHIM • Google Pay • PhonePe • Paytm');
    expect(api.accounts.upiQr).toHaveBeenCalledWith(ID, { amount: undefined });
  });

  it('shows an error state with the server message', async () => {
    api.accounts.upiQr.mockRejectedValue(new Error('This bank account has no UPI ID.'));
    await render({ account: account() });
    expect(container.querySelector('[role="alert"]').textContent).toContain('This bank account has no UPI ID.');
  });

  it('generates a fixed-amount QR and clears back to the open amount', async () => {
    api.accounts.upiQr.mockImplementation(async (_id, { amount }) => ({
      upiLink: `upi://pay?pa=shop@okhdfcbank&pn=Acme&cu=INR${amount ? `&am=${amount.toFixed(2)}` : ''}`,
      upiId: 'shop@okhdfcbank',
      payeeName: 'Acme',
      amount: amount ?? null,
    }));
    await render({ account: account() });

    const input = container.querySelector('#upi-qr-amount');
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    const click = (label) => [...container.querySelectorAll('button')].find((b) => b.textContent === label).click();

    await act(async () => {
      setValue.call(input, '12.345');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => click('Generate'));
    expect(container.textContent).toContain('at most 2 decimal places');

    await act(async () => {
      setValue.call(input, '1499.5');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => click('Generate'));
    await flush();
    expect(api.accounts.upiQr).toHaveBeenLastCalledWith(ID, { amount: 1499.5 });
    expect(container.querySelector('[data-testid="upi-qr-amount"]').textContent).toBe('₹1,499.50');

    await act(async () => click('Clear'));
    await flush();
    expect(container.querySelector('[data-testid="upi-qr-amount"]')).toBeNull();
  });

  it('shows the uploaded QR image when that is the chosen source', async () => {
    await render({ account: account({ upiQrSource: 'UPLOADED', upiQrImageId: 'img-1' }) });
    const img = container.querySelector('img[alt="Uploaded UPI QR code"]');
    expect(img?.getAttribute('src')).toBe('data:image/png;base64,QUJD');
    expect(api.accounts.upiQr).not.toHaveBeenCalled();
    expect(accountsStorage.loadUpiQrImageDataUrl).toHaveBeenCalled();
  });

  it('builds a safe download file name from the bank name', () => {
    expect(upiQrFileName('HDFC Bank')).toBe('HDFC-Bank-upi-qr.png');
    expect(upiQrFileName('State Bank / Main')).toBe('State-Bank-Main-upi-qr.png');
    expect(upiQrFileName('')).toBe('bank-upi-qr.png');
  });
});
