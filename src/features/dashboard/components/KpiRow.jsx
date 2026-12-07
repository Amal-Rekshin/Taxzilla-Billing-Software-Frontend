import React from 'react';
import {
  TrendingUp,
  TrendingDown,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  BadgeDollarSign,
  ReceiptText,
} from 'lucide-react';
import { KpiCard } from './KpiCard';
import { WidgetSkeleton } from './shared/WidgetSkeleton';
import { formatCompactCurrency } from '../utils/formatCurrency';
import { useCurrencySymbol } from '../../../hooks/useFirmSettings';

export function KpiRow({ data, isLoading, hiddenWidgets = [], className = '' }) {
  useCurrencySymbol();
  if (isLoading) {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 ${className}`}>
        {Array.from({ length: 7 }).map((_, i) => (
          <WidgetSkeleton key={i} variant="kpi" />
        ))}
      </div>
    );
  }

  if (!data) return null;

  const isHidden = (key) => hiddenWidgets.includes(key);

  const cards = [
    data.sales && !isHidden('salesKpi') && (
      <KpiCard
        key="sales"
        title="Total Sales"
        amount={data.sales.amount}
        count={data.sales.count}
        countLabel="invoices"
        changePct={data.sales.changePct}
        icon={TrendingUp}
      />
    ),
    data.purchases && !isHidden('purchasesKpi') && (
      <KpiCard
        key="purchases"
        title="Total Purchases"
        amount={data.purchases.amount}
        count={data.purchases.count}
        countLabel="bills"
        changePct={data.purchases.changePct}
        icon={TrendingDown}
      />
    ),
    data.receivable && !isHidden('receivableKpi') && (
      <KpiCard
        key="receivable"
        title="To Collect"
        amount={data.receivable.amount}
        count={data.receivable.partyCount}
        countLabel="parties"
        icon={ArrowDownLeft}
      />
    ),
    data.payable && !isHidden('payableKpi') && (
      <KpiCard
        key="payable"
        title="To Pay"
        amount={data.payable.amount}
        count={data.payable.partyCount}
        countLabel="suppliers"
        icon={ArrowUpRight}
      />
    ),
    data.cashBank && !isHidden('cashBankKpi') && (
      <KpiCard
        key="cashBank"
        title="Cash & Bank"
        amount={data.cashBank.total}
        extra={`Cash: ${formatCompactCurrency(data.cashBank.cash)} | Bank: ${formatCompactCurrency(data.cashBank.bank)}`}
        icon={Landmark}
      />
    ),
    data.profit && !isHidden('profitKpi') && (
      <KpiCard
        key="profit"
        title="Net Profit"
        amount={data.profit.netProfit}
        changePct={data.profit.changePct}
        tooltip="Net Profit = Sales minus Cost of Goods Sold and Operating Expenses for this period."
        extra={data.profit.grossProfit ? `Gross: ${formatCompactCurrency(data.profit.grossProfit)}` : null}
        icon={BadgeDollarSign}
      />
    ),
    data.gstPayable && !isHidden('gstPayableKpi') && (
      <KpiCard
        key="gstPayable"
        title="GST Payable"
        badge="Estimate"
        amount={data.gstPayable.amount}
        tooltip="Estimated Output Tax on sales minus Input Tax Credit on purchases in this period. Final liability depends on GSTR-3B."
        extra={`Output: ${formatCompactCurrency(data.gstPayable.outputTax)} | ITC: ${formatCompactCurrency(data.gstPayable.inputTax)}`}
        icon={ReceiptText}
      />
    ),
  ].filter(Boolean);

  if (cards.length === 0) return null;

  const xlColsClass =
    {
      1: 'xl:grid-cols-1',
      2: 'xl:grid-cols-2',
      3: 'xl:grid-cols-3',
      4: 'xl:grid-cols-4',
      5: 'xl:grid-cols-5',
      6: 'xl:grid-cols-6',
      7: 'xl:grid-cols-7',
    }[cards.length] || 'xl:grid-cols-7';

  const lgColsClass =
    {
      1: 'lg:grid-cols-1',
      2: 'lg:grid-cols-2',
      3: 'lg:grid-cols-3',
    }[cards.length] || 'lg:grid-cols-4';

  return (
    <div className={`flex sm:grid sm:grid-cols-2 ${lgColsClass} ${xlColsClass} gap-2.5 overflow-x-auto pb-1 sm:pb-0 snap-x scrollbar-none ${className}`}>
      {cards.map((card, i) => (
        <div key={card.key || i} className="snap-start flex-1 min-w-[180px] sm:min-w-0">
          {card}
        </div>
      ))}
    </div>
  );
}
