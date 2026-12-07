import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authStore } from '../services/api.js';
import { filterEntriesForCurrentUser, tagRecordWithCurrentUser } from '../utils/salesStorage.js';

describe('Role-Based Record Isolation & Silent Filtration', () => {
  const superAdminRecord = {
    id: 'rec-1',
    docNo: 'INV-001',
    creatorAccountType: 'SUPER_ADMIN',
    createdBy: 'superadmin@taxzilla.in',
    businessId: 'firm-1',
    total: 10000,
  };

  const adminRecord = {
    id: 'rec-2',
    docNo: 'INV-002',
    creatorAccountType: 'ADMIN',
    createdBy: 'admin@taxzilla.in',
    businessId: 'firm-1',
    total: 5000,
  };

  const userRecord = {
    id: 'rec-3',
    docNo: 'INV-003',
    creatorAccountType: 'USER',
    createdBy: 'user@taxzilla.in',
    businessId: 'firm-1',
    total: 2500,
  };

  const userRecord2 = {
    id: 'rec-4',
    docNo: 'INV-004',
    creatorAccountType: 'USER',
    createdBy: 'user2@taxzilla.in',
    businessId: 'firm-1',
    total: 1200,
  };

  const dataset = [superAdminRecord, adminRecord, userRecord, userRecord2];

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('Super Admin Record Access', () => {
    it('Super Admin can view all records created by everyone (Super Admin, Admin, Normal User)', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'super-1',
        email: 'super@taxzilla.in',
        accountType: 'SUPER_ADMIN',
        role: 'SUPER_ADMIN',
      });

      const filtered = filterEntriesForCurrentUser(dataset);

      expect(filtered).toHaveLength(4);
      expect(filtered.map((r) => r.id)).toEqual(['rec-1', 'rec-2', 'rec-3', 'rec-4']);
    });
  });

  describe('Admin Record Access', () => {
    it('Admin can view records created by Admins and Normal Users, but cannot see Super Admin records', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'admin-1',
        email: 'admin@taxzilla.in',
        accountType: 'ADMIN',
        role: 'ADMIN',
      });

      const filtered = filterEntriesForCurrentUser(dataset);

      // Super Admin record (rec-1) must be excluded
      expect(filtered).toHaveLength(3);
      expect(filtered.map((r) => r.id)).toEqual(['rec-2', 'rec-3', 'rec-4']);

      // Ensure no 404 is thrown or triggered
      const hasSuperAdminRecord = filtered.some((r) => r.creatorAccountType === 'SUPER_ADMIN');
      expect(hasSuperAdminRecord).toBe(false);
    });
  });

  describe('Normal User Record Access', () => {
    it('Normal User can view records created by Normal Users, but cannot see Super Admin or Admin records', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'user-1',
        email: 'user@taxzilla.in',
        accountType: 'USER',
        role: 'USER',
      });

      const filtered = filterEntriesForCurrentUser(dataset);

      // Super Admin record (rec-1) and Admin record (rec-2) must be excluded
      expect(filtered).toHaveLength(2);
      expect(filtered.map((r) => r.id)).toEqual(['rec-3', 'rec-4']);

      // Ensure no forbidden records leak
      const forbiddenRecords = filtered.filter(
        (r) => r.creatorAccountType === 'SUPER_ADMIN' || r.creatorAccountType === 'ADMIN'
      );
      expect(forbiddenRecords).toHaveLength(0);
    });
  });

  describe('Silent Non-Disclosure (Zero 404 Errors)', () => {
    it('silently excludes restricted records without throwing errors or dispatching 404 events', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'user-1',
        email: 'user@taxzilla.in',
        accountType: 'USER',
        role: 'USER',
      });

      let errorThrown = false;
      let result = [];
      try {
        result = filterEntriesForCurrentUser(dataset);
      } catch (e) {
        errorThrown = true;
      }

      expect(errorThrown).toBe(false);
      expect(result).toHaveLength(2);
      // Clean silent filtering: length is simply 2, no error states
    });

    it('returns empty array cleanly when dataset has only restricted records', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'user-1',
        email: 'user@taxzilla.in',
        accountType: 'USER',
        role: 'USER',
      });

      const restrictedOnly = [superAdminRecord, adminRecord];
      const result = filterEntriesForCurrentUser(restrictedOnly);

      expect(result).toEqual([]);
    });
  });

  describe('tagRecordWithCurrentUser', () => {
    it('stamps creatorAccountType: SUPER_ADMIN when created by Super Admin', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'sa-99',
        email: 'super@taxzilla.in',
        name: 'Super Director',
        accountType: 'SUPER_ADMIN',
      });

      const tagged = tagRecordWithCurrentUser({ docNo: 'INV-NEW-1', total: 500 });
      expect(tagged.creatorAccountType).toBe('SUPER_ADMIN');
      expect(tagged.createdBy).toBe('sa-99');
    });

    it('stamps creatorAccountType: ADMIN when created by Admin', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'adm-55',
        email: 'admin@taxzilla.in',
        name: 'Firm Manager',
        accountType: 'ADMIN',
      });

      const tagged = tagRecordWithCurrentUser({ docNo: 'INV-NEW-2', total: 600 });
      expect(tagged.creatorAccountType).toBe('ADMIN');
      expect(tagged.createdBy).toBe('adm-55');
    });

    it('stamps creatorAccountType: USER when created by Normal User', () => {
      vi.spyOn(authStore, 'getUser').mockReturnValue({
        id: 'usr-11',
        email: 'clerk@taxzilla.in',
        name: 'Billing Clerk',
        accountType: 'USER',
      });

      const tagged = tagRecordWithCurrentUser({ docNo: 'INV-NEW-3', total: 700 });
      expect(tagged.creatorAccountType).toBe('USER');
      expect(tagged.createdBy).toBe('usr-11');
    });
  });
});
