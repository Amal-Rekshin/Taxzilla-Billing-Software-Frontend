import { FileText, Loader2, MoreVertical, Printer, Share2 } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import ReportDocumentShareModal from '../../../components/common/ReportDocumentShareModal';
import { downloadDocumentPdf, printDocument } from '../../../documents/documentService';
import { documentKeyOf } from '../../../documents/documentTypes';
import { isSavedDocumentId } from '../../../utils/documentShare';
import { resolveDocumentType } from '../../../utils/salesStorage';
import { useReportAccessOverride } from '../ReportAccessContext';
import FloatingMenu, { FloatingMenuItem } from './FloatingMenu';
import { useReportActions } from './ReportActionsContext';
import useReportActionPermissions from './reportPermissions';

/** Print type of each document that can be loaded with its line items. */
const PRINT_TYPES = {
  SALE_INVOICE: 'sale',
  ESTIMATE: 'estimate',
  PROFORMA: 'proforma',
  SALE_ORDER: 'sale-order',
  DELIVERY_CHALLAN: 'challan',
  SALE_RETURN: 'credit-note',
  PURCHASE_BILL: 'purchase',
  PURCHASE_ORDER: 'purchase-order',
  PURCHASE_RETURN: 'debit-note',
};

/** Documents without a transaction type of their own that are read by their id as well. */
const VOUCHERS = ['pay', 'payment_out', 'expense', 'job_work'];

/**
 * What a report row can do. A row is printable only when it is a saved document whose full record (with line items)
 * can be loaded; printing a report row as it is would print an invoice without its items.
 */
export function rowDocument(row) {
  const typeText = String(row?.type || '').trim();
  const backendType =
    resolveDocumentType(row?.rawType) || resolveDocumentType(row?.backendType) || resolveDocumentType(typeText) || null;
  const saved = isSavedDocumentId(row?.id);
  const voucher = backendType ? null : VOUCHERS.find((key) => key === documentKeyOf(typeText));
  const printType = (saved && (PRINT_TYPES[backendType] || voucher)) || null;
  return { backendType, printable: Boolean(printType), printType, voucher: Boolean(voucher) };
}

const iconButton =
  'h-8 w-8 inline-flex items-center justify-center rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-theme-purple/40 disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * Actions of one transaction row in a report (Day Book, All Transactions, Purchase Bills, Cash Flow, Party
 * Statement): Print the document, Share it with the party (WhatsApp / Email with its PDF) and Download its PDF.
 * Reports are read-only, so there is no edit or delete here. Shared-report recipients get Print only, and only when
 * downloads are allowed for the shared firm.
 *
 * `shareRow` lets a report pass the amounts/party it shows for the row when they differ from the raw row.
 */
export default function ReportRowActions({ row, shareRow }) {
  const override = useReportAccessOverride();
  const actions = useReportActions();
  const { readOnly, canExport } = useReportActionPermissions();
  const anchorRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [busy, setBusy] = useState(null); // 'print' | 'pdf'
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const doc = rowDocument(row);
  const label = `${row?.type || 'Transaction'}${row?.refNo || row?.invoiceNo ? ` #${row.refNo || row.invoiceNo}` : ''}`;
  const notify = (tone, text) => actions?.notify?.(tone, text);

  // Vouchers are not part of a shared report's data.
  const canPrint = canExport && doc.printable && !(readOnly && doc.voucher);
  // A shared report's documents belong to another firm: they carry that firm's name and none of this account's settings.
  const sharedFirm = override?.readOnly ? { __sharedFirm: { name: override?.firm?.name || '', gstin: override?.firm?.gstin || '' } } : {};

  const print = async () => {
    if (!canPrint || busy) return;
    setBusy('print');
    try {
      override?.onEvent?.('REPORT_PRINTED', 'print');
      // backendType lets the print loader fetch the saved document with its line items.
      await printDocument({ ...row, backendType: doc.backendType, ...sharedFirm }, doc.printType);
    } catch (err) {
      notify('error', `${label} could not be printed: ${err?.message || 'unknown error'}.`);
    } finally {
      setBusy(null);
    }
  };

  const downloadPdf = async () => {
    if (busy) return;
    setBusy('pdf');
    try {
      const source = shareRow || row;
      const result = await downloadDocumentPdf({ ...source, backendType: doc.backendType || source?.backendType, ...sharedFirm }, doc.printType || source?.type);
      if (result?.ok) notify('success', `Downloaded ${result.fileName}`);
    } catch (err) {
      notify('error', err?.message || `The PDF of ${label} could not be created.`);
    } finally {
      setBusy(null);
    }
  };

  if (readOnly && !canPrint) return null;

  return (
    <div className="flex items-center justify-center gap-0.5" data-print-exclude>
      {canPrint && (
        <button type="button" onClick={print} disabled={Boolean(busy)} className={iconButton} title={`Print ${label}`} aria-label={`Print ${label}`}>
          {busy === 'print' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <Printer className="w-3.5 h-3.5" aria-hidden="true" />}
        </button>
      )}
      {!readOnly && (
        <>
          <button type="button" onClick={() => setSharing(true)} className={iconButton} title={`Share ${label}`} aria-label={`Share ${label}`}>
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            ref={anchorRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((o) => !o);
            }}
            className={iconButton}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`More actions for ${label}`}
            title="More actions"
          >
            {busy === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" /> : <MoreVertical className="w-3.5 h-3.5" aria-hidden="true" />}
          </button>
          <FloatingMenu anchorRef={anchorRef} open={menuOpen} onClose={closeMenu} label={`${label} actions`} width={220} testId="report-row-menu">
            <FloatingMenuItem
              icon={Printer}
              label="Print"
              disabled={!canPrint}
              reason={!canExport ? 'You do not have permission to print in this firm.' : 'Only saved documents can be printed.'}
              busy={busy === 'print'}
              onSelect={() => {
                setMenuOpen(false);
                print();
              }}
            />
            <FloatingMenuItem
              icon={Share2}
              label="Share (WhatsApp / Email)"
              onSelect={() => {
                setMenuOpen(false);
                setSharing(true);
              }}
            />
            <FloatingMenuItem
              icon={FileText}
              label="Download PDF"
              disabled={!canExport}
              reason="You do not have permission to download in this firm."
              busy={busy === 'pdf'}
              onSelect={() => {
                setMenuOpen(false);
                downloadPdf();
              }}
            />
          </FloatingMenu>
        </>
      )}
      {sharing &&
        createPortal(
          <ReportDocumentShareModal row={shareRow || row} onClose={() => setSharing(false)} onToast={(msg) => notify('success', msg)} />,
          document.body
        )}
    </div>
  );
}
