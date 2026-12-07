import React from 'react';
import TransactionGrid from '../../common/TransactionGrid';

/**
 * InvoiceItemGrid
 * Backward-compatible wrapper delegating to the unified TransactionGrid
 */
export default function InvoiceItemGrid(props) {
  return <TransactionGrid {...props} />;
}
