import { describe, it, expect, vi, beforeEach } from 'vitest';
import { analyzeAndSyncAllPlacesFromSessionStorage } from '../services/sessionOrchestrator';
import { authStore } from '../services/api';
import { accountsStorage } from '../utils/accountsStorage';
import { itemsStorage } from '../utils/itemsStorage';
import { partiesStorage } from '../utils/partiesStorage';
import { salesStorage } from '../utils/salesStorage';
import { businessProfileService } from '../utils/businessProfile';

describe('Session Orchestrator - Automatic sessionStorage analysis and multi-place synchronization', () => {
  const sampleUserId = '11111111-2222-3333-4444-555555555555';
  const sampleFirmId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

  beforeEach(() => {
    sessionStorage.clear();
    authStore.clear();
    vi.clearAllMocks();
  });

  it('analyzes sessionStorage active firm and synchronizes all places', async () => {
    // 1. Setup authenticated user
    const sampleUser = {
      id: sampleUserId,
      email: 'accountant@example.com',
      name: 'Test Accountant',
      role: 'ROLE_USER',
      firms: [{ id: sampleFirmId, name: 'Alpha Traders' }],
    };
    authStore.setUser(sampleUser);
    sessionStorage.setItem('taxzilla_active_firm_id', sampleFirmId);

    // 2. Mock storage sync calls
    const syncAccountsSpy = vi.spyOn(accountsStorage, 'syncFromBackend').mockResolvedValue([]);
    const syncItemsSpy = vi.spyOn(itemsStorage, 'syncFromBackend').mockResolvedValue([]);
    const syncPartiesSpy = vi.spyOn(partiesStorage, 'syncFromBackend').mockResolvedValue([]);
    const syncSalesSpy = vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    const syncProfileSpy = vi.spyOn(businessProfileService, 'syncFromBackend').mockResolvedValue();

    let eventFired = false;
    const eventHandler = (e) => {
      eventFired = true;
      expect(e.detail.firmId).toBe(sampleFirmId);
      expect(e.detail.userId).toBe(sampleUserId);
    };
    window.addEventListener('taxzilla_all_places_synced', eventHandler);

    // 3. Trigger orchestrator
    const result = await analyzeAndSyncAllPlacesFromSessionStorage();

    expect(result.success).toBe(true);
    expect(result.firmId).toBe(sampleFirmId);
    expect(authStore.getBusinessId()).toBe(sampleFirmId);
    expect(authStore.getUser()?.email).toBe('accountant@example.com');

    // 4. Verify all places synchronized
    expect(syncAccountsSpy).toHaveBeenCalled();
    expect(syncItemsSpy).toHaveBeenCalled();
    expect(syncPartiesSpy).toHaveBeenCalled();
    expect(syncSalesSpy).toHaveBeenCalled();
    expect(syncProfileSpy).toHaveBeenCalledWith(sampleFirmId);

    expect(eventFired).toBe(true);
    window.removeEventListener('taxzilla_all_places_synced', eventHandler);
  });

  it('falls back to default user firm when active firm is not explicitly in sessionStorage', async () => {
    const sampleUser = {
      id: sampleUserId,
      email: 'user@example.com',
      name: 'Default User',
      firms: [{ id: sampleFirmId, name: 'Default Enterprise' }],
    };
    authStore.setUser(sampleUser);

    vi.spyOn(accountsStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(itemsStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(partiesStorage, 'syncFromBackend').mockResolvedValue([]);
    vi.spyOn(salesStorage, 'syncFromBackend').mockResolvedValue();
    vi.spyOn(businessProfileService, 'syncFromBackend').mockResolvedValue();

    const result = await analyzeAndSyncAllPlacesFromSessionStorage();

    expect(result.success).toBe(true);
    expect(result.firmId).toBe(sampleFirmId);
    expect(authStore.getBusinessId()).toBe(sampleFirmId);
    expect(sessionStorage.getItem('taxzilla_active_firm_id')).toBe(sampleFirmId);
  });
});
