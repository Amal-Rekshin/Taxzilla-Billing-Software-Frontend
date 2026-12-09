import React, { useEffect, Suspense } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { DashboardTopBar } from './DashboardTopBar';
import { QuickActions } from './QuickActions';
import { KpiRow } from './KpiRow';
import { OverdueInvoices } from './OverdueInvoices';
import { LowStock } from './LowStock';
import { RecentTransactions } from './RecentTransactions';
import { DayBookStrip } from './DayBookStrip';
import { BillsToPay } from './BillsToPay';
import { GstDueDates } from './GstDueDates';
import { OnboardingChecklist } from './OnboardingChecklist';
import { AnnouncementsBanner } from './AnnouncementsBanner';
import { PlanBanner } from './PlanBanner';
import { LazyViewportMount } from './shared/LazyViewportMount';
import { WidgetSkeleton } from './shared/WidgetSkeleton';
import { useDashboardRange } from '../hooks/useDashboardRange';
import { useDashboardPermissions } from '../hooks/useDashboardPermissions';
import { useDashboardQuery } from '../hooks/useDashboardQuery';
import { dashboardApi } from '../api/dashboardApi';

// Lazy load chart components for optimal code-splitting below the fold (Section 6 Rule 4)
const SalesPurchaseTrend = React.lazy(() => import('./charts/SalesPurchaseTrend'));
const TopItems = React.lazy(() => import('./charts/TopItems'));
const TopCustomers = React.lazy(() => import('./charts/TopCustomers'));
const PaymentModes = React.lazy(() => import('./charts/PaymentModes'));
const CategorySales = React.lazy(() => import('./charts/CategorySales'));

export default function DashboardPage({
  onNavigateToRoute,
}) {
  const queryClient = useQueryClient();
  const { range, from, to, setRange, hiddenWidgets, toggleWidget, flushHiddenWidgets, resetWidgets } = useDashboardRange();
  const { can } = useDashboardPermissions();

  const isHidden = (key) => hiddenWidgets.includes(key);

  const safeNavigate = (route) => {
    if (typeof onNavigateToRoute === 'function') {
      onNavigateToRoute(route);
    }
  };

  // Fetch Summary KPIs for the active range
  const { data: summaryData, isLoading: isSummaryLoading } = useDashboardQuery({
    widget: 'summary',
    queryFn: () => dashboardApi.getSummary({ range, from, to }),
    range,
    from,
    to,
    enabled: can('dashboard.view'),
  });

  // Listen for data mutation events and invalidate dashboard queries
  useEffect(() => {
    const handleDataChanged = () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    };

    window.addEventListener('taxzilla_invoice_saved', handleDataChanged);
    window.addEventListener('taxzilla_payment_saved', handleDataChanged);
    window.addEventListener('taxzilla_stock_updated', handleDataChanged);
    window.addEventListener('taxzilla_bank_accounts_updated', handleDataChanged);
    window.addEventListener('taxzilla_firm_changed', handleDataChanged);
    window.addEventListener('taxzilla_active_firm_changed', handleDataChanged);

    return () => {
      window.removeEventListener('taxzilla_invoice_saved', handleDataChanged);
      window.removeEventListener('taxzilla_payment_saved', handleDataChanged);
      window.removeEventListener('taxzilla_stock_updated', handleDataChanged);
      window.removeEventListener('taxzilla_bank_accounts_updated', handleDataChanged);
      window.removeEventListener('taxzilla_firm_changed', handleDataChanged);
      window.removeEventListener('taxzilla_active_firm_changed', handleDataChanged);
    };
  }, [queryClient]);

  const showQuickActions = !isHidden('quickActions');
  const showChartsSection = can('dashboard.charts') && !isHidden('charts');
  const showSalesTrend = showChartsSection && !isHidden('salesPurchaseTrend');
  const showTopItems = showChartsSection && !isHidden('topItems');
  const showTopCustomers = showChartsSection && !isHidden('topCustomers');
  const showPaymentModes = showChartsSection && !isHidden('paymentModes');
  const showCategorySales = showChartsSection && !isHidden('categorySales');
  const showCharts = showSalesTrend || showTopItems || showTopCustomers || showPaymentModes || showCategorySales;
  const showOverdue = can('dashboard.receivables') && !isHidden('overdueInvoices');
  const showLowStock = can('dashboard.stock') && !isHidden('lowStock');
  const showRecentTx = can('dashboard.transactions') && !isHidden('recentTransactions');
  const showDayBook = can('dashboard.cash') && !isHidden('dayBook');
  const showBillsToPay = can('dashboard.payables') && !isHidden('billsToPay');
  const showGstDueDates = can('dashboard.gst') && !isHidden('gstDueDates');

  return (
    <div className="w-full p-3 sm:p-5 lg:p-6 space-y-4 max-w-[1600px] mx-auto min-h-0">
      {/* 1. Top Bar */}
      {can('dashboard.view') && (
        <DashboardTopBar
          range={range}
          from={from}
          to={to}
          onRangeChange={setRange}
          onNavigate={safeNavigate}
          hiddenWidgets={hiddenWidgets}
          onToggleWidget={toggleWidget}
          onResetWidgets={resetWidgets}
          onCustomizeClose={flushHiddenWidgets}
        />
      )}

      {/* Announcements Banner */}
      {!isHidden('announcements') && (
        <AnnouncementsBanner />
      )}

      {/* Plan Expiry / Status Banner */}
      {can('dashboard.plan') && !isHidden('planBanner') && (
        <PlanBanner />
      )}

      {/* 2. Quick Actions */}
      {showQuickActions && <QuickActions onNavigate={safeNavigate} />}

      {/* Onboarding Checklist */}
      {!isHidden('onboarding') && (
        <OnboardingChecklist onNavigate={safeNavigate} />
      )}

      {/* 3. KPI Row (5 Phase 1 cards + Net Profit & GST Payable Phase 2) */}
      <KpiRow data={summaryData} isLoading={isSummaryLoading} hiddenWidgets={hiddenWidgets} />

      {/* 4. Two Columns: Overdue Invoices beside Low Stock + Bills to Pay */}
      {(showOverdue || showLowStock || showBillsToPay) && (
        <div className={`grid grid-cols-1 ${showOverdue && (showLowStock || showBillsToPay) ? 'lg:grid-cols-2' : ''} gap-4 items-stretch`}>
          {showOverdue && <OverdueInvoices onNavigate={safeNavigate} className="h-full" />}
          {(showLowStock || showBillsToPay) && (
            <div className="flex flex-col gap-4 h-full">
              {showLowStock && <LowStock className={showBillsToPay ? '' : 'h-full'} />}
              {showBillsToPay && (
                <LazyViewportMount minHeight={120} className="flex-1">
                  <BillsToPay className="h-full" />
                </LazyViewportMount>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. Phase 2 Interactive Charts (Lazy mounted below the fold) */}
      {showCharts && (
        <LazyViewportMount minHeight={180} className="space-y-4">
          <Suspense fallback={<WidgetSkeleton variant="chart" />}>
            {/* Sales vs Purchases Trend Full Width */}
            {showSalesTrend && <SalesPurchaseTrend range={range} from={from} to={to} />}

            {/* Top Items beside Top Customers */}
            {(showTopItems || showTopCustomers) && (
              <div className={`grid grid-cols-1 ${showTopItems && showTopCustomers ? 'lg:grid-cols-2' : ''} gap-4 items-stretch`}>
                {showTopItems && <TopItems range={range} from={from} to={to} className="h-full flex flex-col" />}
                {showTopCustomers && <TopCustomers range={range} from={from} to={to} className="h-full flex flex-col" />}
              </div>
            )}

            {/* Payment Modes beside Category Sales */}
            {(showPaymentModes || showCategorySales) && (
              <div className={`grid grid-cols-1 ${showPaymentModes && showCategorySales ? 'lg:grid-cols-2' : ''} gap-4 items-stretch`}>
                {showPaymentModes && <PaymentModes range={range} from={from} to={to} className="h-full flex flex-col" />}
                {showCategorySales && <CategorySales range={range} from={from} to={to} className="h-full flex flex-col" />}
              </div>
            )}
          </Suspense>
        </LazyViewportMount>
      )}

      {/* 6. Recent Transactions beside Day Book Strip / GST Due Dates */}
      {(showRecentTx || showDayBook || showGstDueDates) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {showRecentTx && (
            <div className="w-full">
              <RecentTransactions onNavigate={safeNavigate} />
            </div>
          )}
          {(showDayBook || showGstDueDates) && (
            <div className="flex flex-col gap-4 w-full">
              {showDayBook && (
                <LazyViewportMount minHeight={120}>
                  <DayBookStrip />
                </LazyViewportMount>
              )}
              {showGstDueDates && (
                <LazyViewportMount minHeight={120}>
                  <GstDueDates />
                </LazyViewportMount>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
