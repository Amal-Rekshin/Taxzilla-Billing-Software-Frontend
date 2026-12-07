// The one confirmation shown before a sale invoice is deleted, from every screen. Whether an invoice may be deleted
// at all is decided by the server (InvoiceActionPolicy); this only describes what is about to happen.

import settingsStorage from './settingsStorage';
import { formatDateDisplay, parseDate } from './dateUtils';
import { deriveInvoiceStatus } from './invoiceActionGuards';

const inr = (v) => `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const RENUMBER_NOTICE =
  'This draft invoice will be deleted. Subsequent eligible draft invoice numbers may be adjusted to maintain a continuous sequence.';
export const KEEP_NUMBERS_NOTICE = 'Other invoice numbers will not change.';
export const NOT_GIVEN_NOTICE = 'If a printed or PDF copy was given to the customer, use Cancel Invoice instead.';

export function buildInvoiceDeleteConfirm(row, autoRenumber = settingsStorage.getSetting('autoRenumberAfterDraftDeletion', false)) {
  const number = row?.docNo || row?.invoiceNo || row?.number || row?.id || '';
  return {
    title: 'Delete Invoice?',
    description: `Are you sure you want to delete invoice ${number}? This action cannot be undone.`,
    details: [
      { label: 'Invoice number', value: String(number) },
      { label: 'Customer', value: row?.party || row?.partyName || row?.customerName || '-' },
      { label: 'Invoice date', value: formatDateDisplay(row?.rawDate || row?.date) || row?.date || '-' },
      { label: 'Total amount', value: inr(row?.total ?? row?.grandTotal ?? row?.amount) },
      { label: 'Status', value: deriveInvoiceStatus(row, parseDate) },
    ],
    notice: `${autoRenumber === true ? RENUMBER_NOTICE : KEEP_NUMBERS_NOTICE} ${NOT_GIVEN_NOTICE}`,
    confirmText: 'Confirm Delete',
    cancelText: 'Cancel',
    variant: 'danger',
  };
}

/** Asks; resolves true only when the user pressed Confirm Delete. */
export async function confirmInvoiceDelete(row) {
  const options = buildInvoiceDeleteConfirm(row);
  if (window.taxzillaConfirm) return (await window.taxzillaConfirm(options)) === true;
  const lines = options.details.map((d) => `${d.label}: ${d.value}`).join('\n');
  return window.confirm(`${options.title}\n\n${options.description}\n\n${lines}\n\n${options.notice}`) === true;
}
