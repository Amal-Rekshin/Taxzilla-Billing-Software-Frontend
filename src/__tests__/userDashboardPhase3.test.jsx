import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { OnboardingChecklist } from '../features/dashboard/components/OnboardingChecklist';
import { OverdueInvoices } from '../features/dashboard/components/OverdueInvoices';
import { PaymentReminderModal } from '../features/dashboard/components/PaymentReminderModal';
import { AnnouncementsBanner } from '../features/dashboard/components/AnnouncementsBanner';
import { PlanBanner } from '../features/dashboard/components/PlanBanner';
import { dashboardApi } from '../features/dashboard/api/dashboardApi';

// Mock dashboard API
vi.mock('../features/dashboard/api/dashboardApi', () => ({
  dashboardApi: {
    getOnboarding: vi.fn(),
    dismissOnboarding: vi.fn(),
    getOverdueInvoices: vi.fn(),
    sendReminder: vi.fn(),
    getAnnouncements: vi.fn(),
    dismissAnnouncement: vi.fn(),
    getPlanStatus: vi.fn(),
  },
}));

// Mock permissions
vi.mock('../features/dashboard/hooks/useDashboardPermissions', () => ({
  useDashboardPermissions: () => ({
    can: (perm) => perm === 'dashboard.plan' || perm === 'dashboard.view' || perm === 'dashboard.receivables',
    permissions: ['dashboard.view', 'dashboard.plan', 'dashboard.receivables'],
  }),
}));

let mockWidgetData = {};

// Mock useDashboardQuery to return synchronous test fixtures
vi.mock('../features/dashboard/hooks/useDashboardQuery', () => ({
  useDashboardQuery: ({ widget }) => {
    const val = mockWidgetData[widget];
    if (val !== undefined) {
      return {
        data: val.data,
        isLoading: val.isLoading || false,
        isError: val.isError || false,
        error: val.error || null,
        refetch: vi.fn(),
      };
    }
    return { data: null, isLoading: false, isError: false, refetch: vi.fn() };
  },
}));

describe('User Dashboard Phase 3 Suite', () => {
  let container;
  let root;

  beforeEach(() => {
    vi.clearAllMocks();
    mockWidgetData = {};
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  const renderComponent = async (ui) => {
    await act(async () => {
      root.render(<MemoryRouter>{ui}</MemoryRouter>);
    });
  };

  describe('OnboardingChecklist', () => {
    it('renders progress bar and checklist steps, showing completed counts', async () => {
      mockWidgetData['onboarding'] = {
        data: {
          dismissed: false,
          completedCount: 2,
          totalCount: 6,
          allCompleted: false,
          steps: [
            { id: 'business_details', title: 'Business Details', description: 'Address & tax info', completed: true, link: '/settings/firm' },
            { id: 'business_logo', title: 'Business Logo', description: 'Upload company logo', completed: false, link: '/settings/firm' },
            { id: 'first_item', title: 'First Item', description: 'Add inventory item', completed: true, link: '/items' },
            { id: 'first_party', title: 'First Customer', description: 'Add party', completed: false, link: '/parties' },
            { id: 'first_invoice', title: 'First Invoice', description: 'Create invoice', completed: false, link: '/sales/new' },
            { id: 'invoice_template', title: 'Invoice Template', description: 'Pick print theme', completed: false, link: '/settings/print' },
          ],
        },
      };

      await renderComponent(<OnboardingChecklist />);

      expect(container.textContent).toContain('Get Started with Taxzilla');
      expect(container.textContent).toContain('2 of 6 completed');
      expect(container.textContent).toContain('Business Details');
      expect(container.textContent).toContain('First Invoice');
    });

    it('dismisses checklist permanently when dismiss button is clicked', async () => {
      mockWidgetData['onboarding'] = {
        data: {
          dismissed: false,
          completedCount: 1,
          totalCount: 6,
          allCompleted: false,
          steps: [
            { id: 'business_details', title: 'Business Details', completed: true, link: '/settings/firm' },
          ],
        },
      };
      dashboardApi.dismissOnboarding.mockResolvedValueOnce({ success: true, dismissed: true });

      await renderComponent(<OnboardingChecklist />);
      expect(container.textContent).toContain('Get Started with Taxzilla');

      const dismissBtn = container.querySelector('button[title="Dismiss checklist"]');
      expect(dismissBtn).not.toBeNull();

      await act(async () => {
        dismissBtn.click();
      });

      expect(dashboardApi.dismissOnboarding).toHaveBeenCalled();
      expect(container.textContent).not.toContain('Get Started with Taxzilla');
    });

    it('renders nothing when all steps are completed', async () => {
      mockWidgetData['onboarding'] = {
        data: {
          dismissed: true,
          completedCount: 6,
          totalCount: 6,
          allCompleted: true,
          steps: [],
        },
      };

      await renderComponent(<OnboardingChecklist />);
      expect(container.innerHTML).toBe('');
    });
  });

  describe('OverdueInvoices & Payment Reminders', () => {
    it('renders Remind button for party with phone and Add phone for party without phone', async () => {
      mockWidgetData['overdue-invoices'] = {
        data: [
          {
            id: 'inv-1',
            partyId: 'party-1',
            partyName: 'Alpha Corp',
            partyPhone: '+919876543210',
            number: 'INV-001',
            dueDate: '2026-11-20',
            balance: 5000,
            daysOverdue: 4,
          },
          {
            id: 'inv-2',
            partyId: 'party-2',
            partyName: 'Beta Ltd',
            partyPhone: null,
            number: 'INV-002',
            dueDate: '2026-11-18',
            balance: 3000,
            daysOverdue: 6,
          },
        ],
      };

      await renderComponent(<OverdueInvoices />);

      expect(container.textContent).toContain('Alpha Corp');
      expect(container.textContent).toContain('Beta Ltd');
      expect(container.textContent).toContain('Remind');
      expect(container.textContent).toContain('Add phone');
    });

    it('PaymentReminderModal opens with prefilled message and sends via WhatsApp', async () => {
      const windowOpenSpy = vi.spyOn(window, 'open').mockImplementation(() => {});
      const invoice = {
        id: 'inv-1',
        partyName: 'Alpha Corp',
        partyPhone: '+919876543210',
        number: 'INV-001',
        dueDate: '2026-11-20',
        balance: 5000,
      };

      dashboardApi.sendReminder.mockResolvedValueOnce({
        success: true,
        reminderId: 'rem-1',
        normalizedPhone: '+919876543210',
        message: 'Dear Alpha Corp...',
        waLink: 'https://wa.me/919876543210?text=Dear%20Alpha',
      });

      const handleClose = vi.fn();
      const handleSuccess = vi.fn();

      await renderComponent(
        <PaymentReminderModal
          isOpen={true}
          onClose={handleClose}
          invoice={invoice}
          onSuccess={handleSuccess}
        />
      );

      expect(container.textContent).toContain('Send Payment Reminder');
      expect(container.textContent).toContain('+919876543210');
      expect(container.textContent).toContain('Alpha Corp');

      // Click Send button
      const sendBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Send on WhatsApp')
      );
      expect(sendBtn).toBeDefined();

      await act(async () => {
        sendBtn.click();
      });

      expect(dashboardApi.sendReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: 'inv-1',
          confirmDuplicate: false,
        })
      );
      expect(windowOpenSpy).toHaveBeenCalledWith(
        'https://wa.me/919876543210?text=Dear%20Alpha',
        '_blank',
        'noopener,noreferrer'
      );
      expect(handleSuccess).toHaveBeenCalled();
      expect(handleClose).toHaveBeenCalled();

      windowOpenSpy.mockRestore();
    });

    it('handles 24h duplicate warning and allows confirmed re-send', async () => {
      const invoice = {
        id: 'inv-1',
        partyName: 'Alpha Corp',
        partyPhone: '+919876543210',
        number: 'INV-001',
        dueDate: '2026-11-20',
        balance: 5000,
      };

      const err = new Error('Duplicate');
      err.response = { status: 409 };
      dashboardApi.sendReminder.mockRejectedValueOnce(err);

      await renderComponent(
        <PaymentReminderModal
          isOpen={true}
          onClose={vi.fn()}
          invoice={invoice}
          onSuccess={vi.fn()}
        />
      );

      const sendBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Send on WhatsApp')
      );

      await act(async () => {
        sendBtn.click();
      });

      // Warning displays
      expect(container.textContent).toContain('Reminder already sent within 24 hours');
      const confirmBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Confirm & Send Again')
      );
      expect(confirmBtn).toBeDefined();

      dashboardApi.sendReminder.mockResolvedValueOnce({
        success: true,
        reminderId: 'rem-2',
        waLink: 'https://wa.me/919876543210?text=confirmed',
      });

      await act(async () => {
        confirmBtn.click();
      });

      expect(dashboardApi.sendReminder).toHaveBeenCalledWith(
        expect.objectContaining({
          invoiceId: 'inv-1',
          confirmDuplicate: true,
        })
      );
    });
  });

  describe('AnnouncementsBanner', () => {
    it('renders announcement details and dismisses when X is clicked', async () => {
      mockWidgetData['announcements'] = {
        data: [
          {
            id: 'ann-1',
            type: 'PRODUCT_UPDATE',
            title: 'Version 2.0 Released',
            body: 'New GST filing and e-way bill features are now live in Taxzilla.',
          },
        ],
      };
      dashboardApi.dismissAnnouncement.mockResolvedValueOnce({ success: true });

      await renderComponent(<AnnouncementsBanner />);

      expect(container.textContent).toContain('Version 2.0 Released');
      expect(container.textContent).toContain('PRODUCT UPDATE');
      expect(container.textContent).toContain('New GST filing and e-way bill features');

      const dismissBtn = container.querySelector('button[title="Dismiss announcement"]');
      expect(dismissBtn).not.toBeNull();

      await act(async () => {
        dismissBtn.click();
      });

      expect(dashboardApi.dismissAnnouncement).toHaveBeenCalledWith('ann-1');
      expect(container.textContent).not.toContain('Version 2.0 Released');
    });
  });

  describe('PlanBanner', () => {
    it('displays expiring warning and toggleable Super Admin support contact', async () => {
      mockWidgetData['plan-status'] = {
        data: {
          planName: 'Enterprise Master',
          planCode: 'ENTERPRISE',
          status: 'ACTIVE',
          daysRemaining: 12,
          isExpired: false,
          urgency: 'WARNING',
          supportEmail: 'billing@taxzilla.in',
          supportPhone: '+91 80000 12345',
        },
      };

      await renderComponent(<PlanBanner />);

      expect(container.textContent).toContain('Subscription Expiring Soon');
      expect(container.textContent).toContain('expires in 12 days');
      expect(container.textContent).toContain('EXPIRING');

      // Click Renewal Support
      const supportBtn = Array.from(container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Renewal Support')
      );
      expect(supportBtn).toBeDefined();

      await act(async () => {
        supportBtn.click();
      });

      expect(container.textContent).toContain('+91 80000 12345');
      expect(container.textContent).toContain('billing@taxzilla.in');
    });

    it('displays live expiring countdown instead of expired when under 24h remain', async () => {
      const futurePeriodEnd = new Date(Date.now() + (14 * 3600 + 34 * 60 + 36) * 1000).toISOString();
      mockWidgetData['plan-status'] = {
        data: {
          planName: 'Enterprise Master',
          planCode: 'ENTERPRISE',
          status: 'ACTIVE',
          currentPeriodEnd: futurePeriodEnd,
          daysRemaining: 0,
          isExpired: false,
          urgency: 'CRITICAL',
          supportEmail: 'billing@taxzilla.in',
          supportPhone: '+91 80000 12345',
        },
      };

      await renderComponent(<PlanBanner />);

      expect(container.textContent).toContain('EXPIRING');
      expect(container.textContent).toContain('Subscription Expiring Soon');
      expect(container.textContent).toContain('14h 34m');
      expect(container.textContent).not.toContain('EXPIRED');
      expect(container.textContent).not.toContain('Subscription Expired');
    });

    it('displays expired alert when plan status is expired', async () => {
      mockWidgetData['plan-status'] = {
        data: {
          planName: 'Basic Tier',
          planCode: 'BASIC',
          status: 'EXPIRED',
          daysRemaining: 0,
          isExpired: true,
          urgency: 'CRITICAL',
          supportEmail: 'billing@taxzilla.in',
          supportPhone: '+91 80000 12345',
        },
      };

      await renderComponent(<PlanBanner />);

      expect(container.textContent).toContain('Subscription Expired');
      expect(container.textContent).toContain('EXPIRED');
      expect(container.textContent).toContain('Your subscription has expired');
    });
  });
});
