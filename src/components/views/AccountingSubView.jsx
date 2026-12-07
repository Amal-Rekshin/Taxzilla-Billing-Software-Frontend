import React from 'react';
import AccountStatementsView from './accounting/AccountStatementsView';
import ChartOfAccountsView from './accounting/ChartOfAccountsView';
import JournalEntriesView from './accounting/JournalEntriesView';

export default function AccountingSubView({ subRoute, onNavigateToCreateSale }) {
  switch (subRoute) {
    case 'journal-entries':
      return <JournalEntriesView onNavigateToCreateSale={onNavigateToCreateSale} />;
    case 'account-statements':
      return <AccountStatementsView onNavigateToCreateSale={onNavigateToCreateSale} />;
    case 'chart-of-accounts':
      return <ChartOfAccountsView onNavigateToCreateSale={onNavigateToCreateSale} />;
    case 'accounting':
    default:
      return <JournalEntriesView onNavigateToCreateSale={onNavigateToCreateSale} />;
  }
}
