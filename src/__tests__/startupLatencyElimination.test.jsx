// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import api, { authStore } from '../services/api';
import { analyzeAndSyncAllPlacesFromSessionStorage } from '../services/sessionOrchestrator';
import accountsStorage, { invalidateAccountsCache } from '../utils/accountsStorage';
import itemsStorage, { invalidateItemsCache } from '../utils/itemsStorage';
import partiesStorage, { invalidatePartiesCache } from '../utils/partiesStorage';
import salesStorage, { invalidateSalesCache } from '../utils/salesStorage';
import FirmPicker from '../components/common/FirmPicker';
import JobWorkOutView from '../components/views/sales/JobWorkOutView';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const mockAuthState = {
  firms: [{ id: '11111111-1111-1111-1111-111111111111', name: 'Test Firm', status: 'ACTIVE' }],
  activeFirm: { id: '11111111-1111-1111-1111-111111111111', name: 'Test Firm', status: 'ACTIVE' },
  setActiveFirm: vi.fn(),
  switchFirm: vi.fn(),
  isSuperAdmin: true,
  isAdmin: false,
  isUser: false,
};

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

describe('Startup latency and duplicate request elimination', () => {
  const firmId = '11111111-1111-1111-1111-111111111111';
  const userId = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    invalidateItemsCache();
    invalidatePartiesCache();
    invalidateAccountsCache();
    invalidateSalesCache();
    authStore.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('waits for in-flight /api/bootstrap so stores do not fire redundant startup requests', async () => {
    authStore.setToken('jwt-token');
    authStore.setUser({
      id: userId,
      email: 'user@taxzilla.in',
      accountType: 'USER',
      firms: [{ id: firmId, name: 'Test Firm' }],
      firmIds: [firmId],
    });
    authStore.setBusinessId(firmId);

    let resolveBootstrap;
    const bootstrapSpy = vi.spyOn(api.bootstrap, 'getAll').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveBootstrap = resolve;
        })
    );
    const itemsSpy = vi.spyOn(api.items, 'list').mockResolvedValue([]);
    const godownsSpy = vi.spyOn(api.godowns, 'list').mockResolvedValue([]);
    const partiesSpy = vi.spyOn(api.parties, 'list').mockResolvedValue([]);
    const accountsSpy = vi.spyOn(api.accounts, 'list').mockResolvedValue([]);

    const orchestratorPromise = analyzeAndSyncAllPlacesFromSessionStorage();

    // Concurrent store syncs launched by mounting components while bootstrap is in-flight
    const itemsSync = itemsStorage.syncFromBackend();
    const partiesSync = partiesStorage.syncFromBackend();
    const accountsSync = accountsStorage.syncFromBackend();

    await act(async () => {
      await Promise.resolve();
    });
    expect(bootstrapSpy).toHaveBeenCalledTimes(1);
    expect(itemsSpy).not.toHaveBeenCalled();
    expect(godownsSpy).not.toHaveBeenCalled();
    expect(partiesSpy).not.toHaveBeenCalled();
    expect(accountsSpy).not.toHaveBeenCalled();

    // Bootstrap resolves even with empty arrays (new firm)
    resolveBootstrap({
      transactions: [],
      parties: [],
      items: [],
      categories: [],
      units: [],
      godowns: [],
      accounts: [],
      business: { id: firmId, name: 'Test Firm' },
    });

    await Promise.all([orchestratorPromise, itemsSync, partiesSync, accountsSync]);

    expect(itemsSpy).not.toHaveBeenCalled();
    expect(godownsSpy).not.toHaveBeenCalled();
    expect(partiesSpy).not.toHaveBeenCalled();
    expect(accountsSpy).not.toHaveBeenCalled();
  });

  it('deduplicates job work out sync with background syncPaymentsAndExpenses', async () => {
    authStore.setToken('jwt-token');
    authStore.setUser({ id: userId, firmIds: [firmId] });
    authStore.setBusinessId(firmId);

    const jwSpy = vi.spyOn(api.jobWorkOut, 'list').mockResolvedValue({
      content: [{ id: 'jw-1', jobNumber: 'JOB-001', partyName: 'Alpha' }],
      totalPages: 1,
      last: true,
    });
    vi.spyOn(api.payments, 'list').mockResolvedValue({ content: [], totalPages: 1, last: true });
    vi.spyOn(api.expenses, 'list').mockResolvedValue({ content: [], totalPages: 1, last: true });

    await salesStorage.syncJobWorkOuts();
    await salesStorage.syncPaymentsAndExpenses();

    expect(jwSpy).toHaveBeenCalledTimes(1);
  });

  it('loads Super Admin hierarchy accessible-firms lazily only when FirmPicker dropdown opens', async () => {
    const accessibleSpy = vi.spyOn(api.hierarchy, 'accessibleFirms').mockResolvedValue([
      { groupType: 'MY_FIRMS', groupName: 'My Firms', firms: mockAuthState.firms },
    ]);

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(<FirmPicker />);
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(accessibleSpy).not.toHaveBeenCalled();

      const trigger = container.querySelector('button[aria-haspopup="listbox"]');
      await act(async () => {
        trigger.click();
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(accessibleSpy).toHaveBeenCalledTimes(1);

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });

  it('shows table skeleton rows in JobWorkOutView while initial challans are loading, then renders rows', async () => {
    authStore.setToken('jwt-token');
    authStore.setUser({ id: userId, firmIds: [firmId] });
    authStore.setBusinessId(firmId);

    let resolveJw;
    vi.spyOn(api.jobWorkOut, 'list').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveJw = resolve;
        })
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/job-work-out']}>
            <JobWorkOutView />
          </MemoryRouter>
        );
      });

      expect(container.querySelectorAll('[data-testid="table-skeleton-row"]').length).toBe(6);
      expect(container.textContent).not.toContain('Add your first job work out challan');

      await act(async () => {
        resolveJw({
          content: [
            {
              id: 'jw-101',
              jobNo: 'JOB-001',
              partyName: 'Guna',
              finishedGoodName: 'CAKE',
              status: 'In Progress',
              totalCost: 40,
            },
          ],
          totalPages: 1,
          last: true,
        });
        await Promise.resolve();
      });
      await act(async () => {
        await Promise.resolve();
      });

      expect(container.querySelectorAll('[data-testid="table-skeleton-row"]').length).toBe(0);
      expect(container.textContent).toContain('JOB-001');
      expect(container.textContent).toContain('Guna');

      await act(async () => {
        root.unmount();
      });
    } finally {
      container.remove();
    }
  });
});
