import { afterEach, describe, expect, it, vi } from 'vitest';
import { errorUnlessExpected, isExpectedFailure, warnUnlessExpected } from '../utils/logger';

describe('logger: expected failures are not logged', () => {
  afterEach(() => vi.restoreAllMocks());

  it('recognises an unreachable backend and permission answers', () => {
    const offline = Object.assign(new Error('Unable to connect. Please check your internet connection.'), { isBackendOffline: true, status: 503 });
    expect(isExpectedFailure(offline)).toBe(true);
    expect(isExpectedFailure(Object.assign(new Error('x'), { status: 403 }))).toBe(true);
    expect(isExpectedFailure(Object.assign(new Error('x'), { status: 401 }))).toBe(true);
    expect(isExpectedFailure("You don't have permission to perform this action.")).toBe(true);
    expect(isExpectedFailure(Object.assign(new Error('Server error'), { status: 500 }))).toBe(false);
    expect(isExpectedFailure(new TypeError('x is undefined'))).toBe(false);
    expect(isExpectedFailure(null)).toBe(false);
  });

  it('still logs real faults', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    warnUnlessExpected('[x] failed:', Object.assign(new Error('x'), { status: 403 }));
    errorUnlessExpected('[x] failed:', Object.assign(new Error('x'), { isBackendOffline: true }));
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
    warnUnlessExpected('[x] failed:', Object.assign(new Error('boom'), { status: 500 }));
    errorUnlessExpected('[x] failed:', new TypeError('bad'));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
