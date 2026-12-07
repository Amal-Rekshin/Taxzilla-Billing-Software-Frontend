// @vitest-environment jsdom
import React, { act } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LiveExpiryCountdown from '../components/common/LiveExpiryCountdown';
import ReadOnlyPageGuard from '../components/subscription/ReadOnlyPageGuard';
import { isSubDayExpiry } from '../utils/expiryCountdown';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    isReadOnlyMode: true,
    isPlanExpired: true,
    isSuperAdmin: true,
    accountType: 'SUPER_ADMIN',
  }),
}));

describe('ReadOnlyPageGuard & Shared Report strict read-only hardening', () => {
  let container;
  let root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    if (root) {
      act(() => root.unmount());
    }
    container?.remove();
    vi.restoreAllMocks();
  });

  it('blocks extended mutation actions, switches, and portal modals while keeping safe controls active', async () => {
    const handlers = {
      suspend: vi.fn(),
      activate: vi.fn(),
      resetAccess: vi.fn(),
      assignFirms: vi.fn(),
      cancelInvoice: vi.fn(),
      toggleSwitch: vi.fn(),
      portalSave: vi.fn(),
      resetFilters: vi.fn(),
      closeModal: vi.fn(),
      printReport: vi.fn(),
    };

    await act(async () => {
      root.render(
        <MemoryRouter>
          <ReadOnlyPageGuard isReadOnlyOverride={true}>
            <div>
              <button type="button" onClick={handlers.suspend}>Suspend Organization</button>
              <button type="button" onClick={handlers.activate}>Activate</button>
              <button type="button" onClick={handlers.resetAccess}>Reset Access</button>
              <button type="button" onClick={handlers.assignFirms}>Assign Firms</button>
              <button type="button" onClick={handlers.cancelInvoice}>Cancel Invoice</button>
              <button type="button" role="switch" aria-checked="false" onClick={handlers.toggleSwitch}>Menu Lock</button>
              <button type="button" onClick={handlers.resetFilters}>Reset Filters</button>
              <button type="button" onClick={handlers.printReport}>Print</button>
              {createPortal(
                <div role="dialog" aria-modal="true" data-testid="portal-modal">
                  <button type="button" onClick={handlers.closeModal}>Cancel</button>
                  <button type="button" onClick={handlers.portalSave}>Save Changes</button>
                </div>,
                document.body
              )}
            </div>
          </ReadOnlyPageGuard>
        </MemoryRouter>
      );
    });

    const portalSaveBtn = Array.from(document.body.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Save Changes')
    );
    const portalCloseBtn = Array.from(document.body.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Cancel'
    );
    const allButtons = Array.from(container.querySelectorAll('button'));
    const findBtn = (txt) => allButtons.find((b) => b.textContent?.includes(txt));

    for (const label of ['Suspend Organization', 'Activate', 'Reset Access', 'Assign Firms', 'Cancel Invoice', 'Menu Lock']) {
      const btn = findBtn(label);
      expect(btn.getAttribute('aria-disabled')).toBe('true');
      await act(async () => {
        btn.click();
      });
    }
    expect(portalSaveBtn.getAttribute('aria-disabled')).toBe('true');
    await act(async () => {
      portalSaveBtn.click();
    });

    expect(handlers.suspend).not.toHaveBeenCalled();
    expect(handlers.activate).not.toHaveBeenCalled();
    expect(handlers.resetAccess).not.toHaveBeenCalled();
    expect(handlers.assignFirms).not.toHaveBeenCalled();
    expect(handlers.cancelInvoice).not.toHaveBeenCalled();
    expect(handlers.toggleSwitch).not.toHaveBeenCalled();
    expect(handlers.portalSave).not.toHaveBeenCalled();

    // Safe controls remain active
    const resetFilterBtn = findBtn('Reset Filters');
    const printBtn = findBtn('Print');
    expect(resetFilterBtn.getAttribute('aria-disabled')).toBeNull();
    expect(printBtn.getAttribute('aria-disabled')).toBeNull();
    expect(portalCloseBtn.getAttribute('aria-disabled')).toBeNull();

    await act(async () => {
      resetFilterBtn.click();
      printBtn.click();
      portalCloseBtn.click();
    });
    expect(handlers.resetFilters).toHaveBeenCalledTimes(1);
    expect(handlers.printReport).toHaveBeenCalledTimes(1);
    expect(handlers.closeModal).toHaveBeenCalledTimes(1);
  });

  it('does not keep running countdown once expiry timestamp has passed', () => {
    const now = new Date('2026-12-01T16:49:00+05:30').getTime();
    const pastIso = '2026-12-01T10:00:00+05:30';
    const futureTodayDateOnly = '2026-12-01';

    expect(isSubDayExpiry(pastIso, 0, now)).toBe(false);
    expect(isSubDayExpiry(futureTodayDateOnly, 0, now)).toBe(true);

    const html = renderToString(
      <LiveExpiryCountdown target={Date.now() - 10_000} daysRemaining={0} suffix=" left" />
    );
    expect(html).toContain('Expired');
    expect(html).not.toContain('left');
  });
});
