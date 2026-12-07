import React, { lazy, Suspense } from 'react';

const SaleInvoicesView = lazy(() => import('./sales/SaleInvoicesView'));
const EstimatesQuotationView = lazy(() => import('./sales/EstimatesQuotationView'));
const ProformaInvoiceView = lazy(() => import('./sales/ProformaInvoiceView'));
const PaymentInView = lazy(() => import('./sales/PaymentInView'));
const SaleOrderView = lazy(() => import('./sales/SaleOrderView'));
const DeliveryChallanView = lazy(() => import('./sales/DeliveryChallanView'));
const SaleReturnView = lazy(() => import('./sales/SaleReturnView'));
const TaxzillaPosView = lazy(() => import('./sales/TaxzillaPosView'));
const JobWorkOutView = lazy(() => import('./sales/JobWorkOutView'));
const SalesGraphView = lazy(() => import('./sales/SalesGraphView'));
const GstModelDocumentsView = lazy(() => import('./sales/GstModelDocumentsView'));

import TaxzillaLoader from '../loading/TaxzillaLoader';

const SubViewFallback = () => (
  <TaxzillaLoader message="Loading Module..." />
);

export default function SaleSubView({
  subRoute,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToCreateEstimate,
  onNavigateToCreateProforma,
  onNavigateToCreateCreditNote,
  onNavigateToCreateDeliveryChallan,
  onNavigateToCreateSaleOrder,
  onNavigateToSettings,
  transactions = []
}) {
  return (
    <Suspense fallback={<SubViewFallback />}>
      {(() => {
        switch (subRoute) {
          case 'sale-invoices':
            return (
              <SaleInvoicesView
                onNavigateToCreateSale={onNavigateToCreateSale}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
                onNavigateToCreateCreditNote={onNavigateToCreateCreditNote}
                onNavigateToCreateDeliveryChallan={onNavigateToCreateDeliveryChallan}
                onNavigateToSettings={onNavigateToSettings}
                transactions={transactions}
              />
            );
          case 'estimate-quotation':
            return (
              <EstimatesQuotationView
                onNavigateToCreateSale={onNavigateToCreateSale}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
                onNavigateToCreateEstimate={onNavigateToCreateEstimate}
                onNavigateToSettings={onNavigateToSettings}
              />
            );
          case 'proforma-invoice':
            return <ProformaInvoiceView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToCreateProforma={onNavigateToCreateProforma} onNavigateToSettings={onNavigateToSettings} />;
          case 'payment-in':
            return <PaymentInView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
          case 'sale-order':
            return (
              <SaleOrderView
                onNavigateToCreateSale={onNavigateToCreateSale}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
                onNavigateToCreateSaleOrder={onNavigateToCreateSaleOrder}
                onNavigateToSettings={onNavigateToSettings}
              />
            );
          case 'delivery-challan':
            return <DeliveryChallanView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToCreateDeliveryChallan={onNavigateToCreateDeliveryChallan} onNavigateToSettings={onNavigateToSettings} />;
          case 'sale-return':
            return <SaleReturnView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToCreateCreditNote={onNavigateToCreateCreditNote} onNavigateToSettings={onNavigateToSettings} />;
          case 'taxzilla-pos':
            return (
              <TaxzillaPosView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />
            );
          case 'job-work-out':
            return (
              <JobWorkOutView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />
            );
          case 'sales-graph':
            return (
              <SalesGraphView
                onNavigateToSale={onNavigateToCreateSale}
                onNavigateToCreateSale={onNavigateToCreateSale}
                onNavigateToPurchase={onNavigateToCreatePurchase}
                onNavigateToCreatePurchase={onNavigateToCreatePurchase}
                onNavigateToSettings={onNavigateToSettings}
              />
            );
          case 'gst-model-documents':
          case 'invoice-models':
          case 'sale-model-documents':
            return (
              <GstModelDocumentsView
                onNavigateToCreateSale={onNavigateToCreateSale}
                onNavigateToSettings={onNavigateToSettings}
              />
            );
          default:
            return <SaleInvoicesView onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} transactions={transactions} />;
        }
      })()}
    </Suspense>
  );
}
