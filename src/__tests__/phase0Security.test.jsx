// @vitest-environment jsdom
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, authStore } from '../services/api';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Phase 0 Frontend Safety Fixes Verification', () => {

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    authStore.clear();
  });

  it('F11 & F1: src/ directory contains no legacy passwords, no ensureAuthToken, and no hardcoded tenant fallback', () => {
    const srcDir = path.resolve(__dirname, '..');
    const forbiddenPatterns = [
      'taxzilla123',
      'rekshin',
      'password123',
      'ensureAuthToken',
      '37debb03-cc8f-44a0-98e4-862be174f908'
    ];

    const scanDirectory = (dir) => {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
          if (file !== 'node_modules' && file !== '__tests__') {
            scanDirectory(fullPath);
          }
        } else if (/\.(jsx?|tsx?)$/.test(file)) {
          const content = fs.readFileSync(fullPath, 'utf8');
          for (const pattern of forbiddenPatterns) {
            const found = content.includes(pattern);
            if (found) {
              throw new Error(`Forbidden security violation: found pattern "${pattern}" in ${fullPath}`);
            }
            expect(found).toBe(false);
          }
        }
      }
    };

    scanDirectory(srcDir);
  });

  it('F3: Authentication state is strictly backed by in-memory token, not storage', () => {
    expect(authStore.getToken()).toBeNull();
    expect(authStore.isAuthenticated()).toBe(false);

    // Attempt tampering with localStorage / sessionStorage
    localStorage.setItem('taxzilla_auth', 'true');
    localStorage.setItem('taxzilla_token', 'fake-jwt-token');
    sessionStorage.setItem('taxzilla_auth', 'true');
    sessionStorage.setItem('taxzilla_token', 'fake-jwt-token');

    // In-memory authority must refuse storage tokens
    expect(authStore.getToken()).toBeNull();
    expect(authStore.isAuthenticated()).toBe(false);
  });

  it('F4: Role and admin authority is derived strictly from in-memory /auth/me user', () => {
    // Attempt privilege escalation via storage tampering
    localStorage.setItem('taxzilla_role', 'ADMIN');
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({
      email: 'hacker@taxzilla.in',
      role: 'ADMIN',
      accountType: 'SUPER_ADMIN'
    }));

    // authStore must not trust storage
    expect(authStore.isAdmin()).toBe(false);

    // Set legitimate in-memory user
    authStore.setUser({
      id: 'legit-admin-id',
      email: 'admin@taxzilla.in',
      accountType: 'ADMIN',
      role: 'ROLE_ADMIN'
    });
    expect(authStore.isAdmin()).toBe(true);

    authStore.setUser({
      id: 'regular-user-id',
      email: 'user@taxzilla.in',
      accountType: 'USER',
      role: 'ROLE_USER'
    });
    expect(authStore.isAdmin()).toBe(false);
  });

  it('F5: adminStorage is completely purged and deleted from src/utils', () => {
    const adminStoragePath = path.resolve(__dirname, '../utils/adminStorage.js');
    expect(fs.existsSync(adminStoragePath)).toBe(false);
  });

  it('F6: Active firm is not defaulted or guessed, and not stored in localStorage', () => {
    authStore.clear();
    expect(authStore.getBusinessId()).toBeNull();

    // Set active firm
    const sampleFirmId = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
    authStore.setBusinessId(sampleFirmId);

    // Verify written to memory/sessionStorage, NOT localStorage
    expect(localStorage.getItem('taxzilla_active_business_id')).toBeNull();
    expect(sessionStorage.getItem('taxzilla_active_business_id')).toBe(sampleFirmId);
    expect(authStore.getBusinessId()).toBe(sampleFirmId);

    authStore.clear();
    expect(sessionStorage.getItem('taxzilla_active_business_id')).toBeNull();
  });

  it('F8: api.auditLogs.purge is completely deleted', () => {
    expect(api.auditLogs.purge).toBeUndefined();
    expect(api.auditLogs.clear).toBeUndefined();
  });

  it('F2 & F3: Calling api.auth.login makes exactly one request without fallback loops', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: { get: () => 'application/json' },
      json: async () => ({ message: 'Invalid email or password' }),
      text: async () => 'Invalid email or password'
    });
    globalThis.fetch = fetchMock;

    await expect(api.auth.login({ email: 'wrong@test.com', password: 'badpassword' }))
      .rejects.toThrow('Invalid email or password');

    // Exactly one call made, no fallback passwords attempted
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // No password or token written to localStorage or sessionStorage
    expect(localStorage.getItem('taxzilla_token')).toBeNull();
    expect(sessionStorage.getItem('taxzilla_token')).toBeNull();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      expect(localStorage.getItem(key)).not.toContain('badpassword');
    }
  });
});
