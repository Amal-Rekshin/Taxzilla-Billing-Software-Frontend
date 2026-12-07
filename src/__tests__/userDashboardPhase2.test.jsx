import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { KpiRow } from '../features/dashboard/components/KpiRow';
import { DayBookStrip } from '../features/dashboard/components/DayBookStrip';
import { BillsToPay } from '../features/dashboard/components/BillsToPay';
import { GstDueDates } from '../features/dashboard/components/GstDueDates';
import { CustomizeMenu } from '../features/dashboard/components/CustomizeMenu';

// Mock TanStack Query / useDashboardQuery
vi.mock('../features/dashboard/hooks/useDashboardQuery', () => ({
  useDashboardQuery: ({ queryKey, queryFn }) => {
    const key = queryKey[1];
    if (key === 'dayBook') {
      return {
        data: {
          date: '2026-11-24',
          openingCash: '12000.00',
          cashIn: '5000.00',
          cashOut: '2000.00',
          closingCash: '15000.00',
          entryCount: 4,
        },
        isLoading: false,
        isError: false,
      };
    }
    if (key === 'billsToPay') {
      return {
        data: [
          {
            id: 'bill-1',
            billNumber: 'PB-2026-001',
            partyId: 'sup-1',
            partyName: 'Supplier FastLogistics',
            dueDate: '2026-11-27',
            balance: '8500.00',
            daysLeft: 3,
          },
          {
            id: 'bill-2',
            billNumber: 'PB-2026-002',
            partyId: 'sup-2',
            partyName: 'Power Grid Co',
            dueDate: '2026-11-24',
            balance: '1200.00',
            daysLeft: 0,
          },
        ],
        isLoading: false,
        isError: false,
      };
    }
    if (key === 'gstDueDates') {
      return {
        data: {
          hasGstRegistration: true,
          gstin: '29ABCDE1234F1Z5',
          gstr1: {
            formName: 'GSTR-1',
            filingPeriod: 'November 2026',
            dueDate: '2026-12-11',
            daysLeft: 17,
            urgency: 'NEUTRAL',
          },
          gstr3b: {
            formName: 'GSTR-3B',
            filingPeriod: 'November 2026',
            dueDate: '2026-12-20',
            daysLeft: 26,
            urgency: 'NEUTRAL',
          },
        },
        isLoading: false,
        isError: false,
      };
    }
    return { data: null, isLoading: false, isError: false };
  },
}));

describe('User Dashboard Phase 2 Unit & Component Tests', () => {
  let container;
  let root;

  beforeEach(() => {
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

  describe('Phase 2 KPI Cards: Net Profit & GST Payable', () => {
    it('renders Profit and GST Payable cards alongside core KPIs', async () => {
      const summaryData = {
        sales: { amount: '245000.00', count: 38, changePct: 12.5 },
        profit: { netProfit: '45000.00', grossProfit: '60000.00', changePct: 8.4 },
        gstPayable: { amount: '11000.00', outputTax: '18000.00', inputTax: '7000.00' },
      };

      await renderComponent(<KpiRow data={summaryData} isLoading={false} />);

      const text = container.textContent;
      expect(text).toContain('Total Sales');
      expect(text).toContain('Net Profit');
      expect(text).toContain('GST Payable');
      expect(text).toContain('Estimate'); // GST badge
      expect(text).toContain('₹45,000'); // Indian formatting
      expect(text).toContain('₹11,000');
    });

    it('hides widgets that are specified in hiddenWidgets', async () => {
      const summaryData = {
        sales: { amount: '245000.00', count: 38, changePct: 12.5 },
        profit: { netProfit: '45000.00', grossProfit: '60000.00', changePct: 8.4 },
        gstPayable: { amount: '11000.00', outputTax: '18000.00', inputTax: '7000.00' },
      };

      await renderComponent(
        <KpiRow data={summaryData} isLoading={false} hiddenWidgets={['profitKpi']} />
      );

      const text = container.textContent;
      expect(text).toContain('Total Sales');
      expect(text).toContain('GST Payable');
      expect(text).not.toContain('Net Profit'); // Hidden!
    });
  });

  describe('DayBookStrip Component', () => {
    it('renders Opening Cash, Cash In, Cash Out, and Closing Cash correctly', async () => {
      await renderComponent(<DayBookStrip />);

      const text = container.textContent;
      expect(text).toContain('Day Book');
      expect(text).toContain("Today's cash movements");
      expect(text).toContain('Opening Cash');
      expect(text).toContain('₹12,000.00');
      expect(text).toContain('Cash In');
      expect(text).toContain('+₹5,000.00');
      expect(text).toContain('Cash Out');
      expect(text).toContain('-₹2,000.00');
      expect(text).toContain('Closing Cash');
      expect(text).toContain('₹15,000.00');
    });
  });

  describe('BillsToPay Component', () => {
    it('renders bills due soon with balance and days left badges', async () => {
      await renderComponent(<BillsToPay days={7} />);

      const text = container.textContent;
      expect(text).toContain('Bills to Pay');
      expect(text).toContain('Supplier FastLogistics');
      expect(text).toContain('PB-2026-001');
      expect(text).toContain('3d left');
      expect(text).toContain('Power Grid Co');
      expect(text).toContain('Due Today');
      expect(text).toContain('₹8,500.00');
      expect(text).toContain('₹1,200.00');

      const payButtons = container.querySelectorAll('button');
      expect(payButtons.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('GstDueDates Component', () => {
    it('renders GSTR-1 and GSTR-3B countdowns with GSTIN badge', async () => {
      await renderComponent(<GstDueDates />);

      const text = container.textContent;
      expect(text).toContain('GST Due Dates');
      expect(text).toContain('GSTIN: 29ABCDE1234F1Z5');
      expect(text).toContain('GSTR-1');
      expect(text).toContain('GSTR-3B');
      expect(text).toContain('November 2026');
      expect(text).toContain('17 days left');
      expect(text).toContain('26 days left');
    });
  });

  describe('CustomizeMenu Component', () => {
    it('opens dropdown and allows toggling widget visibility', async () => {
      const toggleMock = vi.fn();
      await renderComponent(
        <CustomizeMenu hiddenWidgets={['profitKpi']} onToggleWidget={toggleMock} />
      );

      const button = container.querySelector('button');
      expect(button.textContent).toContain('Customize');

      // Click to open menu
      await act(async () => {
        button.click();
      });

      expect(container.textContent).toContain('Customize Dashboard');
      expect(container.textContent).toContain('Sales KPI');
      expect(container.textContent).toContain('Net Profit');

      // Click a toggle label
      const labels = container.querySelectorAll('label');
      expect(labels.length).toBeGreaterThan(0);

      await act(async () => {
        labels[0].click();
      });

      expect(toggleMock).toHaveBeenCalled();
    });

    it('calls onClose when close button is clicked', async () => {
      const closeMock = vi.fn();
      await renderComponent(
        <CustomizeMenu hiddenWidgets={[]} onToggleWidget={() => {}} onClose={closeMock} />
      );

      const button = container.querySelector('button');
      await act(async () => {
        button.click();
      });

      const closeBtn = container.querySelector('button[type="button"]:has(svg.lucide-x), button:has(svg)');
      const allButtons = container.querySelectorAll('button');
      const xBtn = Array.from(allButtons).find((b) => b.querySelector('svg.lucide-x'));
      expect(xBtn).toBeTruthy();

      await act(async () => {
        xBtn.click();
      });

      expect(closeMock).toHaveBeenCalled();
    });
  });
});
