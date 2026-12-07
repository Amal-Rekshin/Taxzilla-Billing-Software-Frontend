import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import TrialCountdown from '../components/subscription/TrialCountdown';
import TrialStatusBanner from '../components/subscription/TrialStatusBanner';
import TrialExpiredBanner from '../components/subscription/TrialExpiredBanner';
import ReadOnlyModeBanner from '../components/subscription/ReadOnlyModeBanner';
import PurchaseRequiredScreen from '../components/subscription/PurchaseRequiredScreen';
import ReadOnlyPageGuard from '../components/subscription/ReadOnlyPageGuard';

describe('7-Day Free Trial, Purchase Gate & Read-Only Mode UI', () => {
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

  it('renders TrialCountdown and TrialStatusBanner with exact remaining days message', () => {
    const html = renderToString(
      <TrialStatusBanner daysRemaining={5} onUpgrade={() => {}} canPurchase />
    );
    expect(html).toContain('Your free trial expires in 5 days.');
    expect(html).toContain('Upgrade Plan');
    expect(html).toContain('7-Day Trial');
  });

  it('renders TrialExpiredBanner and ReadOnlyModeBanner with data-safe messaging', () => {
    const expiredHtml = renderToString(
      <TrialExpiredBanner onPurchase={() => {}} canPurchase />
    );
    expect(expiredHtml).toContain('Access temporarily limited:');
    expect(expiredHtml).toContain('Please choose a plan to continue using all features.');
    expect(expiredHtml).toContain('Choose Plan');

    const roHtml = renderToString(<ReadOnlyModeBanner onUpgrade={() => {}} />);
    expect(roHtml).toContain('read-only-mode-banner');
    expect(roHtml).toContain('Your current plan does not allow editing.');
    expect(roHtml).toContain('Choose Plan');
  });

  it('renders PurchaseRequiredScreen for no-trial Super Admin accounts', () => {
    const html = renderToString(
      <PurchaseRequiredScreen
        user={{ name: 'Anand Kumar', email: 'anand@taxzilla.in' }}
        onOpenFullBilling={() => {}}
        onLogout={() => {}}
      />
    );
    expect(html).toContain('Purchase Required to Activate Workspace');
    expect(html).toContain('Anand Kumar');
    expect(html).toContain('Monthly');
    expect(html).toContain('Yearly');
    // Renewal is manual; automatic renewal (Razorpay Subscriptions) is not offered until it exists.
    expect(html).toContain('Manual renewal');
    expect(html).not.toContain('Auto Renewal');
    expect(html).toContain('billing@taxzilla.in');
  });

  it('ReadOnlyPageGuard disables create/edit/delete buttons and shows upgrade prompt while allowing search/view', async () => {
    const onCreate = vi.fn();
    const onSearch = vi.fn();

    await act(async () => {
      root.render(
        <MemoryRouter>
          <ReadOnlyPageGuard isReadOnlyOverride={true}>
            <div>
              <button type="button" onClick={onSearch}>Search Invoices</button>
              <button type="button" onClick={onCreate}>Create Invoice</button>
            </div>
          </ReadOnlyPageGuard>
        </MemoryRouter>
      );
    });

    const buttons = Array.from(container.querySelectorAll('button'));
    const searchBtn = buttons.find((b) => b.textContent.includes('Search Invoices'));
    const createBtn = buttons.find((b) => b.textContent.includes('Create Invoice'));

    expect(searchBtn.getAttribute('aria-disabled')).toBeNull();
    expect(createBtn.getAttribute('aria-disabled')).toBe('true');

    await act(async () => {
      searchBtn.click();
    });
    expect(onSearch).toHaveBeenCalledTimes(1);

    await act(async () => {
      createBtn.click();
    });
    expect(onCreate).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Your free trial has expired. Your existing data is safe.');
  });

  it('TrialCountdown shows the singular day message', () => {
    const countdownHtml = renderToString(<TrialCountdown daysRemaining={1} />);
    expect(countdownHtml).toContain('Your free trial expires in 1 day.');
  });
});
