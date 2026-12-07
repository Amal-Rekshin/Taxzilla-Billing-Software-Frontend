// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { formatCurrency, formatCompactCurrency } from '../features/dashboard/utils/formatCurrency';
import { WidgetCard } from '../features/dashboard/components/shared/WidgetCard';
import { KpiCard } from '../features/dashboard/components/KpiCard';
import { ChangeBadge } from '../features/dashboard/components/shared/ChangeBadge';
import { KpiRow } from '../features/dashboard/components/KpiRow';

describe('User Dashboard Phase 1 Unit & Component Tests', () => {
  describe('formatCurrency (Indian Grouping)', () => {
    it('formats numbers with standard Indian digit grouping (e.g. ₹12,34,567.80)', () => {
      const formatted = formatCurrency(1234567.8);
      const clean = formatted.replace(/\u00A0/g, ' ');
      expect(clean).toContain('12,34,567.80');
      expect(clean).toContain('₹');
    });

    it('handles zero, null, undefined and negative numbers cleanly', () => {
      expect(formatCurrency(0)).toContain('0.00');
      expect(formatCurrency(null)).toContain('0.00');
      expect(formatCurrency(undefined)).toContain('0.00');
      expect(formatCurrency(-5000)).toContain('5,000.00');
    });

    it('formats compact currency for mobile displays', () => {
      expect(formatCompactCurrency(245000)).toBe('₹2.45L');
      expect(formatCompactCurrency(15000000)).toBe('₹1.50Cr');
      expect(formatCompactCurrency(45000)).toBe('₹45.0k');
      expect(formatCompactCurrency(500)).toBe('₹500.00');
    });
  });

  describe('ChangeBadge', () => {
    it('shows a dash when changePct is null or undefined (Section 11 requirement)', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(<ChangeBadge changePct={null} />);
      });
      expect(container.textContent).toContain('—');
    });

    it('renders positive change with arrow and percentage text', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(<ChangeBadge changePct={12.5} />);
      });
      expect(container.textContent).toContain('+12.5%');
    });

    it('renders negative change with arrow and percentage text', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(<ChangeBadge changePct={-4.2} />);
      });
      expect(container.textContent).toContain('-4.2%');
    });
  });

  describe('WidgetCard States', () => {
    it('renders loading skeleton when isLoading is true', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <WidgetCard title="Test Widget" isLoading={true}>
            <div>Loaded Content</div>
          </WidgetCard>
        );
      });
      expect(container.textContent).toContain('Test Widget');
      expect(container.querySelector('.animate-pulse')).not.toBeNull();
      expect(container.textContent).not.toContain('Loaded Content');
    });

    it('renders error state with Retry button and handles click', async () => {
      const retryMock = vi.fn();
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <WidgetCard
            title="Test Widget"
            isError={true}
            error={{ message: 'Network error 500' }}
            onRetry={retryMock}
          >
            <div>Loaded Content</div>
          </WidgetCard>
        );
      });

      expect(container.textContent).toContain('Network error 500');
      const retryBtn = container.querySelector('button');
      expect(retryBtn).not.toBeNull();
      retryBtn.click();
      expect(retryMock).toHaveBeenCalledTimes(1);
    });

    it('renders empty state with helpful message and call to action', async () => {
      const actionMock = vi.fn();
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <WidgetCard
            title="Recent Transactions"
            isEmpty={true}
            emptyMessage="No transactions yet"
            emptyActionLabel="Create your first invoice"
            onEmptyAction={actionMock}
          >
            <div>Loaded Content</div>
          </WidgetCard>
        );
      });

      expect(container.textContent).toContain('No transactions yet');
      const ctaBtn = container.querySelector('button');
      expect(ctaBtn).not.toBeNull();
      expect(ctaBtn.textContent).toBe('Create your first invoice');
      ctaBtn.click();
      expect(actionMock).toHaveBeenCalledTimes(1);
    });

    it('renders content when loaded successfully without error', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <WidgetCard title="Test Widget">
            <div>Loaded Real Content</div>
          </WidgetCard>
        );
      });
      expect(container.textContent).toContain('Loaded Real Content');
    });
  });

  describe('KpiCard & KpiRow', () => {
    it('KpiCard displays formatted amounts and dash for null changePct', async () => {
      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(
          <KpiCard
            title="Total Sales"
            amount="245000.00"
            count={38}
            countLabel="invoices"
            changePct={null}
          />
        );
      });

      expect(container.textContent).toContain('Total Sales');
      expect(container.textContent).toContain('38 invoices');
      expect(container.textContent).toContain('—');
    });

    it('KpiRow omits cards that are missing from response (server-side permission filtering)', async () => {
      const partialData = {
        sales: { amount: '100000.00', count: 12, changePct: 5.5 },
        // purchases omitted
        receivable: { amount: '50000.00', partyCount: 4 },
        // payable omitted
        cashBank: { cash: '10000.00', bank: '90000.00', total: '100000.00' },
      };

      const container = document.createElement('div');
      const root = createRoot(container);
      await act(async () => {
        root.render(<KpiRow data={partialData} isLoading={false} />);
      });

      expect(container.textContent).toContain('Total Sales');
      expect(container.textContent).toContain('To Collect');
      expect(container.textContent).toContain('Cash & Bank');

      // Purchases and To Pay were omitted and must not be rendered
      expect(container.textContent).not.toContain('Total Purchases');
      expect(container.textContent).not.toContain('To Pay');
    });
  });
});
