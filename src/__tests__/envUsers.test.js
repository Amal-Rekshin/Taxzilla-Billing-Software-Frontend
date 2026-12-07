import { describe, it, expect } from 'vitest';
import BACKEND_ENV_USERS, {
  getBackendEnvUsersList,
  getAllTierUsersList,
  getOwnerEmail,
  getDeveloperEmail,
  isAdminEmail,
  isSuperAdminEmail,
} from '../utils/envUsers';

describe('Backend Environment Users Utility', () => {
  it('loads developer and owner backend users (placeholders only; passwords are never in the browser bundle)', () => {
    expect(BACKEND_ENV_USERS.developer).toBeDefined();
    expect(BACKEND_ENV_USERS.owner).toBeDefined();

    expect(BACKEND_ENV_USERS.developer.email).toBe('alice@example.com');
    expect(BACKEND_ENV_USERS.developer.password).toBe('');
    expect(BACKEND_ENV_USERS.developer.role).toBe('Developer');

    expect(BACKEND_ENV_USERS.owner.email).toBe('bob@example.com');
    expect(BACKEND_ENV_USERS.owner.password).toBe('');
    expect(BACKEND_ENV_USERS.owner.role).toBe('Platform Owner');
  });

  it('lists the single application user for quick fill', () => {
    const list = getBackendEnvUsersList();
    expect(list.length).toBe(1);
    expect(list[0].key).toBe('owner');
    expect(list[0].email).toBe('bob@example.com');
  });

  it('lists single active application user in getAllTierUsersList', () => {
    const list = getAllTierUsersList();
    expect(list.length).toBe(1);
    expect(list[0].key).toBe('owner');
    expect(list[0].email).toBe('bob@example.com');
  });

  it('provides helper getters for owner and developer', () => {
    expect(getOwnerEmail()).toBe('bob@example.com');
    expect(getDeveloperEmail()).toBe('alice@example.com');
  });

  it('does not hardcode admin or super admin emails when env variables are unset', () => {
    expect(isAdminEmail('admin@taxzilla.in')).toBe(false);
    expect(isAdminEmail('other@example.com')).toBe(false);

    expect(isSuperAdminEmail('superadmin@taxzilla.in')).toBe(false);
    expect(isSuperAdminEmail('bob@example.com')).toBe(false);
  });
});
