// @vitest-environment jsdom
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BillingView from '../components/views/admin/BillingView';
import PlansSubscriptionsView from '../components/views/superadmin/PlansSubscriptionsView';
import PlatformBillingView from '../components/views/superadmin/PlatformBillingView';
import PlatformPaymentsView from '../components/views/superadmin/PlatformPaymentsView';
import api from '../services/api';

// Mock AuthContext
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'super-1', name: 'Super Admin', email: 'super@taxzilla.com', accountType: 'SUPER_ADMIN' },
    isAdmin: true,
    isSuperAdmin: true,
    hasMenuAccess: () => true,
  }),
}));

describe('Phase G Platform Billing, Plans, Invoicing & Payments Frontend Verification', () => {

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. API client contains all Phase G endpoints for Admin Billing & Super Admin Billing', () => {
    // Tenant Billing API
    expect(api.billing).toBeDefined();
    expect(typeof api.billing.getPlans).toBe('function');
    expect(typeof api.billing.validateCoupon).toBe('function');
    expect(typeof api.billing.checkout).toBe('function');
    expect(typeof api.billing.getPaymentStatus).toBe('function');
    expect(typeof api.billing.getSubscription).toBe('function');
    expect(typeof api.billing.getInvoices).toBe('function');
    expect(typeof api.billing.downloadInvoicePdf).toBe('function');

    // Super Admin Billing API
    expect(api.super.billing).toBeDefined();

    // Plans
    expect(api.super.billing.plans).toBeDefined();
    expect(typeof api.super.billing.plans.list).toBe('function');
    expect(typeof api.super.billing.plans.create).toBe('function');
    expect(typeof api.super.billing.plans.update).toBe('function');
    expect(typeof api.super.billing.plans.archive).toBe('function');

    // Payments
    expect(api.super.billing.payments).toBeDefined();
    expect(typeof api.super.billing.payments.list).toBe('function');
    expect(typeof api.super.billing.payments.stats).toBe('function');
    expect(typeof api.super.billing.payments.getOrgPayments).toBe('function');
    expect(typeof api.super.billing.payments.verify).toBe('function');
    expect(typeof api.super.billing.payments.recordOffline).toBe('function');
    expect(typeof api.super.billing.payments.refund).toBe('function');

    // Invoices & Credit Notes
    expect(api.super.billing.invoices).toBeDefined();
    expect(typeof api.super.billing.invoices.list).toBe('function');
    expect(typeof api.super.billing.invoices.downloadPdf).toBe('function');

    expect(api.super.billing.creditNotes).toBeDefined();
    expect(typeof api.super.billing.creditNotes.list).toBe('function');
    expect(typeof api.super.billing.creditNotes.downloadPdf).toBe('function');

    // Subscriptions
    expect(api.super.billing.subscriptions).toBeDefined();
    expect(typeof api.super.billing.subscriptions.get).toBe('function');
    expect(typeof api.super.billing.subscriptions.extendValidity).toBe('function');
  });

  it('2. PlansSubscriptionsView renders without throwing exceptions', () => {
    const html = renderToString(
      <MemoryRouter>
        <PlansSubscriptionsView />
      </MemoryRouter>
    );
    expect(html).toContain('Plans &amp; Subscriptions');
    expect(html).toContain('Plans Catalog');
    expect(html).toContain('Organization Subscriptions');
  });

  it('3. PlatformPaymentsView renders metric cards and controls without throwing exceptions', () => {
    const html = renderToString(
      <MemoryRouter>
        <PlatformPaymentsView />
      </MemoryRouter>
    );
    expect(html).toContain('Platform Payments &amp; Revenue');
    expect(html).toContain('Record Offline Payment');
    expect(html).toContain('Filter Status:');
  });

  it('5. PlatformBillingView renders GST Invoices and Credit Notes tabs without throwing exceptions', () => {
    const html = renderToString(
      <MemoryRouter>
        <PlatformBillingView />
      </MemoryRouter>
    );
    expect(html).toContain('Platform Invoices &amp; Credit Notes');
    expect(html).toContain('GST Tax Invoices');
    expect(html).toContain('Credit Notes');
  });

  it('6. BillingView renders plans selection and invoices list without throwing exceptions', () => {
    const html = renderToString(
      <MemoryRouter>
        <BillingView />
      </MemoryRouter>
    );
    expect(html).toContain('Upgrade or Renew Your Plan');
    expect(html).toContain('Monthly Billing');
    expect(html).toContain('Yearly Billing');
    expect(html).toContain('Tax Invoices &amp; Billing History');
  });
});

