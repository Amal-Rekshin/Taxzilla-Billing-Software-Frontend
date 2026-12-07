import React, { lazy, Suspense } from 'react';
import TaxzillaLoader from '../loading/TaxzillaLoader';

const PurchaseBillsView = lazy(() => import('./purchases/PurchaseBillsView'));
const PaymentOutView = lazy(() => import('./purchases/PaymentOutView'));
const ExpensesView = lazy(() => import('./purchases/ExpensesView'));
const PurchaseOrderView = lazy(() => import('./purchases/PurchaseOrderView'));
const SaleReturnView = lazy(() => import('./sales/SaleReturnView'));

const SubViewFallback = () => (
  <TaxzillaLoader message="Loading Module..." />
);

export default function PurchaseSubView({
  subRoute,
  onNavigateToCreatePurchase,
  onNavigateToCreatePO,
  onNavigateToCreatePaymentOut,
  onNavigateToAddExpense,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDebitNote,
}) {
  return (
    <Suspense fallback={<SubViewFallback />}>
      {(() => {
        switch (subRoute) {
          case 'purchase-bills':
            return <PurchaseBillsView onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
          case 'payment-out':
            return (
              <PaymentOutView
                onNavigateToCreatePaymentOut={onNavigateToCreatePaymentOut}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
              />
            );
          case 'expenses':
            return (
              <ExpensesView
                onNavigateToAddExpense={onNavigateToAddExpense}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
              />
            );
          case 'purchase-order':
            return (
              <PurchaseOrderView
                onNavigateToCreatePO={onNavigateToCreatePO}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
              />
            );
          case 'purchase-return':
            return (
              <SaleReturnView
                mode="purchase-return"
                onNavigateToCreateDebitNote={onNavigateToCreateDebitNote}
                onNavigateToCreateCreditNote={onNavigateToCreateCreditNote}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
              />
            );
          default:
            return <PurchaseBillsView onNavigateToCreatePurchase={onNavigateToCreatePurchase} />;
        }
      })()}
    </Suspense>
  );
}

