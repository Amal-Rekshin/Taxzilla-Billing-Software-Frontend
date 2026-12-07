import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/api', () => ({
  api: {
    accounts: {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      uploadUpiQrImage: vi.fn(),
      deleteUpiQrImage: vi.fn(),
      getUpiQrImage: vi.fn(),
    },
    loans: { list: vi.fn() },
  },
  authStore: {
    hasBusiness: vi.fn(() => true),
    isAuthenticated: vi.fn(() => true),
    getBusinessId: vi.fn(() => 'b1'),
    getUser: vi.fn(() => ({})),
  },
}));

import { api } from '../services/api';
import accountsStorage, { mapBackendAccount } from '../utils/accountsStorage';

const ID = '11111111-1111-1111-1111-111111111111';
const backendAccount = (over = {}) => ({
  id: ID,
  name: 'HDFC Current',
  type: 'BANK',
  bankName: 'HDFC Bank',
  openingBalance: 0,
  currentBalance: 0,
  upiId: 'shop@okhdfcbank',
  upiPayeeName: 'Acme',
  upiQrSource: 'GENERATED',
  upiQrImageId: null,
  extraDataJson: JSON.stringify({ isDefault: true, printOfflineUPI: true }),
  ...over,
});

describe('mapBackendAccount UPI fields', () => {
  it('reads the V12 columns', () => {
    const a = mapBackendAccount(backendAccount());
    expect(a).toMatchObject({ upiId: 'shop@okhdfcbank', upiPayeeName: 'Acme', upiQrSource: 'GENERATED', upiColumns: true });
  });

  it('reads the legacy JSON copy from a backend without the columns', () => {
    const legacy = { id: ID, name: 'X', type: 'BANK', extraDataJson: JSON.stringify({ upiId: 'old@ybl' }) };
    expect(mapBackendAccount(legacy)).toMatchObject({ upiId: 'old@ybl', upiColumns: false, upiQrSource: 'GENERATED' });
  });

  it('ignores a stale JSON copy once the column exists (a cleared UPI ID stays cleared)', () => {
    const a = mapBackendAccount(backendAccount({ upiId: null, extraDataJson: JSON.stringify({ upiId: 'stale@ybl' }) }));
    expect(a.upiId).toBe('');
  });
});

describe('accountsStorage UPI writes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount())]);
  });

  it('sends UPI fields as columns and drops the JSON copy', async () => {
    api.accounts.update.mockImplementation(async (id, payload) => backendAccount({ upiId: payload.upiId, upiPayeeName: payload.upiPayeeName }));
    await accountsStorage.updateAccount(ID, { upiId: '  New@OKAXIS ', upiPayeeName: ' New Name ' });

    const payload = api.accounts.update.mock.calls[0][1];
    expect(payload.upiId).toBe('new@okaxis');
    expect(payload.upiPayeeName).toBe('New Name');
    expect(JSON.parse(payload.extraDataJson).upiId).toBeUndefined();
    expect(accountsStorage.getAccountById(ID).upiId).toBe('new@okaxis');
  });

  it('keeps writing the JSON copy to a backend without the columns', async () => {
    accountsStorage.saveAccounts([mapBackendAccount({ id: ID, name: 'X', type: 'BANK', extraDataJson: '{}' })]);
    api.accounts.update.mockResolvedValue(null);
    await accountsStorage.updateAccount(ID, { upiId: 'kept@ybl' });
    expect(JSON.parse(api.accounts.update.mock.calls[0][1].extraDataJson).upiId).toBe('kept@ybl');
  });

  it('applies the account returned by an upload', async () => {
    api.accounts.uploadUpiQrImage.mockResolvedValue(backendAccount({ upiQrSource: 'UPLOADED', upiQrImageId: 'img-2' }));
    const next = await accountsStorage.uploadUpiQrImage(ID, new Blob(['x'], { type: 'image/png' }));
    expect(next).toMatchObject({ upiQrSource: 'UPLOADED', upiQrImageId: 'img-2' });
    expect(accountsStorage.getAccountById(ID).upiQrImageId).toBe('img-2');
  });

  it('rolls back a new account the server rejects as invalid, and reports why', async () => {
    const err = Object.assign(new Error('Enter a valid UPI ID'), { status: 400 });
    api.accounts.create.mockRejectedValue(err);
    const before = accountsStorage.getAccounts().length;
    await expect(accountsStorage.addAccount({ name: 'Bad', upiId: 'nope' })).rejects.toThrow('Enter a valid UPI ID');
    expect(accountsStorage.getAccounts()).toHaveLength(before);
  });
});

describe('getInvoiceUpiAccount', () => {
  it('is the default bank account with offline UPI printing on and a UPI ID or uploaded QR', () => {
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount())]);
    expect(accountsStorage.getInvoiceUpiAccount()?.id).toBe(ID);
  });

  it('is null when printing is off, the account is not default, or nothing is configured', () => {
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount({ extraDataJson: JSON.stringify({ isDefault: true, printOfflineUPI: false }) }))]);
    expect(accountsStorage.getInvoiceUpiAccount()).toBeNull();
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount({ extraDataJson: JSON.stringify({ isDefault: false }) }))]);
    expect(accountsStorage.getInvoiceUpiAccount()).toBeNull();
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount({ upiId: null }))]);
    expect(accountsStorage.getInvoiceUpiAccount()).toBeNull();
  });

  it('accepts an uploaded QR without a UPI ID', () => {
    accountsStorage.saveAccounts([mapBackendAccount(backendAccount({ upiId: null, upiQrSource: 'UPLOADED', upiQrImageId: 'img-1' }))]);
    expect(accountsStorage.getInvoiceUpiAccount()?.upiQrImageId).toBe('img-1');
  });
});
