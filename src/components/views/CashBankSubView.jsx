import React from 'react';
import BankAccountsView from './cashbank/BankAccountsView';
import CashInHandView from './cashbank/CashInHandView';
import ChequesView from './cashbank/ChequesView';
import LoanAccountsView from './cashbank/LoanAccountsView';

export default function CashBankSubView({
  subRoute,
  onNavigateToRoute,
  onNavigateToPos,
  onNavigateToCreateSale,
  onNavigateToCreatePurchase,
  onNavigateToSettings
}) {
  switch (subRoute) {
    case 'bank-accounts':
      return <BankAccountsView onNavigateToRoute={onNavigateToRoute} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
    case 'cash-in-hand':
      return <CashInHandView onNavigateToRoute={onNavigateToRoute} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
    case 'cheques':
      return <ChequesView onNavigateToRoute={onNavigateToRoute} onNavigateToPos={onNavigateToPos} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
    case 'loan-accounts':
      return <LoanAccountsView onNavigateToRoute={onNavigateToRoute} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
    default:
      return <BankAccountsView onNavigateToRoute={onNavigateToRoute} onNavigateToCreateSale={onNavigateToCreateSale} onNavigateToCreatePurchase={onNavigateToCreatePurchase} onNavigateToSettings={onNavigateToSettings} />;
  }
}

