/** Item 10: every new invoice / bill carries one save reference (client_ref) that the server uses to drop repeats. */
import { describe, expect, it } from 'vitest';
import { mapFrontendVoucherToBackend } from '../utils/salesStorage';

const voucher = (extra = {}) => ({ partyId: '0f6b3a52-8a3e-4d6f-9d0a-6c1f2e3d4b5a', date: '01/04/2026', items: [], ...extra });

describe('save reference (clientRef)', () => {
  it('is sent with the payload, the same on every retry of that record', () => {
    const rec = voucher({ clientRef: 'a1b2c3d4-0000-4000-8000-000000000001' });
    expect(mapFrontendVoucherToBackend(rec).clientRef).toBe('a1b2c3d4-0000-4000-8000-000000000001');
    expect(mapFrontendVoucherToBackend(rec).clientRef).toBe(mapFrontendVoucherToBackend({ ...rec }).clientRef);
  });

  it('is left out when the record has none, and capped at the server limit of 64 characters', () => {
    expect(mapFrontendVoucherToBackend(voucher()).clientRef).toBeUndefined();
    expect(mapFrontendVoucherToBackend(voucher({ clientRef: 'x'.repeat(80) })).clientRef).toHaveLength(64);
  });
});
