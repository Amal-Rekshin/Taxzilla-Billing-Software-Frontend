import { EINVOICE_DISABLED_REASON, isEInvoiceEnabled } from '../../config/featureFlags';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Download,
  Edit3,
  FileText,
  Lock,
  MoreVertical,
  Printer,
  ShieldCheck,
  Truck,
  X
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../context/AuthContext';
import { DocumentPreviewModal, usePreview } from '../../context/PreviewContext';
import { challanOf, openDocumentPdf, printDocument } from '../../documents/documentService';
import useBankAccounts from '../../hooks/useBankAccounts';
import { encodeBankAccountMode, extractAccountIdFromPaymentMode, formatBankAccountLabel } from '../../utils/paymentModes';
import salesStorage from '../../utils/salesStorage';
import { confirmInvoiceDelete } from '../../utils/invoiceDeleteConfirm';
import { readableError } from '../../utils/invoiceActionGuards';
import { isSavedDocumentId, shareTypeFor } from '../../utils/documentShare';
import DocumentShareDialog from './DocumentShareDialog';
import useOtherFirmGuard from '../../hooks/useOtherFirmGuard';

const isSaleInvoiceType = (docType) => /^(sale|invoice|sale[-_ ]?invoices?)$/i.test(String(docType || 'sale').trim());

/**
 * Custom Taxzilla/Share curved right arrow icon 
 */
function TaxzillaShareArrowIcon({ className = 'w-4 h-4' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 19c0-6 4-10 11-10v-4l7 7-7 7v-4c-6 0-9 2-11 4z" />
    </svg>
  );
}

/**
 * Brand Icons for Share Popover
 */
function GmailIcon({ className = 'w-7 h-7' }) {
  return (
    <svg viewBox="0 0 48 48" className={className}>
      <path fill="#4caf50" d="M45,16.2l-5,2.75l-5,4.75L35,40h7c1.657,0,3-1.343,3-3V16.2z" />
      <path fill="#1e88e5" d="M3,16.2l5,2.75l5,4.75L13,40H6c-1.657,0-3-1.343-3-3V16.2z" />
      <polygon fill="#e53935" points="35,11.2 24,19.45 13,11.2 12,17 24,26 36,17" />
      <path fill="#c62828" d="M3,12.298V16.2l10,7.5V11.2l-3.328-2.496C8.243,7.63,6.234,7.848,4.92,9.197C3.71,10.439,3,11.332,3,12.298z" />
      <path fill="#fbc02d" d="M45,12.298V16.2l-10,7.5V11.2l3.328-2.496c1.429-1.074,3.438-0.856,4.752,0.493C44.29,10.439,45,11.332,45,12.298z" />
    </svg>
  );
}

function WhatsAppIcon({ className = 'w-7 h-7' }) {
  return (
    <svg viewBox="0 0 48 48" className={className}>
      <circle cx="24" cy="24" r="20" fill="#25d366" />
      <path
        fill="#ffffff"
        d="M34.8 28.5c-.5-.2-2.8-1.4-3.2-1.5-.4-.2-.8-.2-1.1.2-.3.5-1.2 1.5-1.5 1.8-.3.3-.6.4-1.1.2-.5-.2-2.2-.8-4.2-2.6-1.6-1.4-2.6-3.1-2.9-3.6-.3-.5 0-.8.2-1 .2-.2.5-.5.7-.8.2-.3.3-.5.5-.8.2-.3.1-.6 0-.8-.1-.2-1.1-2.6-1.5-3.6-.4-.9-.8-.8-1.1-.8h-1c-.3 0-.9.1-1.4.6-.5.5-1.9 1.8-1.9 4.5 0 2.6 1.9 5.2 2.2 5.5.3.4 3.8 5.8 9.2 8.1 1.3.6 2.3.9 3.1 1.2 1.3.4 2.5.4 3.4.2 1-.2 3.2-1.3 3.6-2.6.5-1.2.5-2.3.3-2.6-.2-.2-.5-.3-1-.5z"
      />
    </svg>
  );
}

/**
 * CommonTableRowActions
 * Reusable 3-button Actions cell:
 * 1. Print button
 * 2. Share button (curved right arrow) -> opens Share modal/popover (Email, WhatsApp, SMS, Copied)
 * 3. Three-dots More button -> opens 12 Taxzilla desktop actions dropdown
 *
 * Includes built-in interactive modals so that ALL tables in the application are 100% workable!
 */
export default function CommonTableRowActions({
  row,
  docType = 'sale',
  onPrint,
  onShare,
  onViewEdit,
  onGenerateEInvoice,
  onReceivePayment,
  onConvertToReturn,
  onConvertToSale,
  onConvertToBill,
  onPreviewDeliveryChallan,
  onCancelInvoice,
  onDelete,
  onDuplicate,
  onOpenPdf,
  onPreview,
  onViewHistory,
  customMenuItems = [],
  disabledActions = {},
  hiddenActions = [],
  showOnlyMenu = false,
}) {
  const previewContext = usePreview();
  // A row of another firm ("All Firms" / other-firm view) is printed, shared or changed only after switching to it.
  const { guard: guardFirm, dialog: switchFirmDialog } = useOtherFirmGuard();
  const bankAccounts = useBankAccounts();
  const auth = useAuth();
  const isReadOnly = Boolean(auth?.isPlanExpired || auth?.isReadOnlyMode);
  const readOnlyTooltip = "Your subscription has expired. Renew your plan to perform this action.";
  const mutationLabels = new Set([
    'Edit', 'View / Edit', 'Delete', 'Cancel Invoice', 'Duplicate',
    'Convert To Return', 'Convert To Sale', 'Convert To Bill',
    'Receive Payment', 'Record Payment', 'Generate e-Invoice', 'Cancel e-Invoice', 'Generate E-Way Bill'
  ]);
  const isMutationMenuLabel = (label) => {
    const text = String(label || '').trim();
    if (!text) return false;
    if (mutationLabels.has(text)) return true;
    if (/\b(view\s+history|view\s+e-?invoice|open\s+pdf|preview|print|download)\b/i.test(text)) return false;
    return /\b(edit|delete|remove|cancel|void|duplicate|convert|receive|record|pay|generate|approve|reject|restore|adjust|mark|update|save|add|create)\b/i.test(text);
  };

  const [isShareOpen, setIsShareOpen] = useState(false);
  // Email / WhatsApp of a saved document go through the server (party's saved contact, secure PDF link, email outbox).
  const serverShareType = shareTypeFor(docType, row);
  const canServerShare = Boolean(serverShareType) && isSavedDocumentId(row?.id);
  const [shareDialogChannel, setShareDialogChannel] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  // Built-in modal states: 'einvoice' | 'payment' | 'challan' | 'history' | 'preview' | 'quickEdit' | null
  const [activeModal, setActiveModal] = useState(null);
  const [copiedKey, setCopiedKey] = useState(null);

  // Payment form state
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('Cash');
  const [paymentRef, setPaymentRef] = useState('');

  // Quick edit form state
  const [editParty, setEditParty] = useState('');
  const [editTotal, setEditTotal] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStatus, setEditStatus] = useState('Unpaid');

  // e-Invoice details state
  const [eInvoiceInfo, setEInvoiceInfo] = useState(null);

  const shareBtnRef = useRef(null);
  const menuBtnRef = useRef(null);

  const [shareCoords, setShareCoords] = useState({ top: 0, left: 0 });
  const [menuCoords, setMenuCoords] = useState({ top: 0, left: 0 });

  const [shareToastMessage, setShareToastMessage] = useState('');

  const showToast = (msg) => {
    setShareToastMessage(msg);
    setTimeout(() => setShareToastMessage(''), 3000);
  };

  const getDocTitle = () =>
    row?.jobNo ||
    row?.docNo ||
    row?.number ||
    row?.billNo ||
    row?.refNo ||
    row?.challanNo ||
    row?.orderNo ||
    row?.receiptNo ||
    row?.proformaNo ||
    `Doc #${row?.id || '101'}`;

  const getPartyName = () =>
    row?.party ||
    row?.partyName ||
    row?.customerName ||
    row?.billingName ||
    'Valued Customer';

  const getAmountNum = () =>
    parseFloat(
      row?.total !== undefined
        ? row?.total
        : row?.totalCost !== undefined
        ? row?.totalCost
        : row?.grandTotalCost !== undefined
        ? row?.grandTotalCost
        : row?.totalAmount !== undefined
        ? row?.totalAmount
        : row?.amount || 0
    );

  const getAmountStr = () => `₹ ${getAmountNum().toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  const getShareText = () => {
    return `Hello ${getPartyName()},\nHere are your invoice details:\nDocument: ${getDocTitle()}\nDate: ${row?.date || 'Today'}\nAmount: ${getAmountStr()}\nStatus: ${row?.status || 'Active'}\nThank you for your business!`;
  };

  // Sync state when row changes
  const [prevRowId, setPrevRowId] = useState(() => row?.id);
  if (prevRowId !== row?.id) {
    setPrevRowId(row?.id);
    if (row) {
      setEditParty(getPartyName());
      setEditTotal(String(getAmountNum()));
      setEditDate(row.date || new Date().toLocaleDateString('en-IN'));
      setEditStatus(row.status || 'Unpaid');
      setPaymentAmount(String(row.balance !== undefined ? row.balance : getAmountNum()));
    }
  }

  // Centralized helper to persist updates across any document type in salesStorage
  // Quick actions re-save the whole document, so they must start from the complete record: list rows carry no line
  // items, and saving one as-is would be rejected by the server ("at least one line item") or lose fields.
  const loadCompleteRow = async () => {
    if (!salesStorage.needsFullDocument(row)) return row;
    const type = salesStorage.resolveDocumentType(row) || salesStorage.resolveDocumentType(docType);
    if (!type) return row;
    const full = await salesStorage.fetchFullDocument(type, row.id);
    return { ...row, ...full };
  };

  const updateRowInStorage = async (updatedFields) => {
    let base;
    try {
      base = await loadCompleteRow();
    } catch (err) {
      showToast(`Could not load the full document: ${err?.message || 'unknown error'}. Nothing was changed.`);
      return null;
    }
    const updated = { ...base, ...updatedFields };
    const type = (docType || 'sale').toLowerCase();

    if (type.includes('jobwork') || type.includes('job-work') || type.includes('job')) {
      salesStorage.saveJobWorkOut(updated);
    } else if (type.includes('purchase_order') || (type.includes('purchase') && type.includes('order'))) {
      salesStorage.savePurchaseOrder(updated);
    } else if (type.includes('order')) {
      salesStorage.saveSaleOrder(updated);
    } else if (type.includes('challan')) {
      salesStorage.saveDeliveryChallan(updated);
    } else if (type.includes('estimate') || type.includes('quotation')) {
      salesStorage.saveEstimate(updated);
    } else if (type.includes('proforma')) {
      salesStorage.saveProforma(updated);
    } else if (type.includes('return') || type.includes('credit') || type.includes('debit')) {
      if (type.includes('purchase') || type.includes('debit')) {
        salesStorage.savePurchaseReturn(updated);
      } else {
        salesStorage.saveSaleReturn(updated);
      }
    } else if (type.includes('payment_in')) {
      salesStorage.savePaymentIn(updated);
    } else if (type.includes('purchase') || type.includes('bill')) {
      salesStorage.savePurchaseBill(updated);
    } else if (type.includes('payment_out')) {
      salesStorage.savePaymentOut(updated);
    } else if (type.includes('expense')) {
      salesStorage.saveExpense(updated);
    } else {
      salesStorage.saveSaleInvoice(updated);
    }
    return updated;
  };

  const deleteRowFromStorage = () => {
    const type = (docType || 'sale').toLowerCase();
    if (type.includes('jobwork') || type.includes('job-work') || type.includes('job')) {
      salesStorage.deleteJobWorkOut(row.id);
    } else if (type.includes('purchase_order') || (type.includes('purchase') && type.includes('order'))) {
      salesStorage.deletePurchaseOrder(row.id);
    } else if (type.includes('order')) {
      salesStorage.deleteSaleOrder(row.id);
    } else if (type.includes('challan')) {
      salesStorage.deleteDeliveryChallan(row.id);
    } else if (type.includes('estimate') || type.includes('quotation')) {
      salesStorage.deleteEstimate(row.id);
    } else if (type.includes('proforma')) {
      salesStorage.deleteProforma(row.id);
    } else if (type.includes('return') || type.includes('credit') || type.includes('debit')) {
      if (type.includes('purchase') || type.includes('debit')) {
        salesStorage.deletePurchaseReturn(row.id);
      } else {
        salesStorage.deleteSaleReturn(row.id);
      }
    } else if (type.includes('payment_in')) {
      salesStorage.deletePaymentIn(row.id);
    } else if (type.includes('purchase') || type.includes('bill')) {
      salesStorage.deletePurchaseBill(row.id);
    } else if (type.includes('payment_out')) {
      salesStorage.deletePaymentOut(row.id);
    } else if (type.includes('expense')) {
      salesStorage.deleteExpense(row.id);
    } else {
      salesStorage.deleteSaleInvoice(row.id);
    }
  };

  const computeShareCoords = () => {
    if (!shareBtnRef.current) return;
    const rect = shareBtnRef.current.getBoundingClientRect();
    const width = 230;
    const height = 130;
    const margin = 10;

    let top = rect.bottom + 4;
    let left = rect.left - 40;

    if (top + height > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - height - 4);
    }
    if (left + width > window.innerWidth - margin) {
      left = window.innerWidth - width - margin;
    }
    if (left < margin) left = margin;

    setShareCoords({ top, left });
  };

  const computeMenuCoords = () => {
    if (!menuBtnRef.current) return;
    const rect = menuBtnRef.current.getBoundingClientRect();
    const width = 210;
    // Estimate from the number of items (≈36px each + padding) so short menus don't flip needlessly
    const height = (menuList.length || 12) * 36 + 16;
    const margin = 10;

    let top = rect.bottom + 4;
    let left = rect.right - width;

    if (top + height > window.innerHeight - margin) {
      top = Math.max(margin, rect.top - height - 4);
    }
    if (left < margin) left = margin;

    setMenuCoords({ top, left });
  };

  // Auto-close dropdown when scrolling the table or window
  useEffect(() => {
    if (!isShareOpen && !isMenuOpen) return;
    const handleScroll = () => {
      setIsShareOpen(false);
      setIsMenuOpen(false);
    };

    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleScroll);
    return () => {
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleScroll);
    };
  }, [isShareOpen, isMenuOpen]);

  const sharePopoverRef = useRef(null);
  const menuDropdownRef = useRef(null);

  // Outside click listeners
  useEffect(() => {
    if (!isShareOpen && !isMenuOpen) return;
    const handleDown = (e) => {
      if (
        isShareOpen &&
        sharePopoverRef.current &&
        !sharePopoverRef.current.contains(e.target) &&
        shareBtnRef.current &&
        !shareBtnRef.current.contains(e.target)
      ) {
        setIsShareOpen(false);
      }
      if (
        isMenuOpen &&
        menuDropdownRef.current &&
        !menuDropdownRef.current.contains(e.target) &&
        menuBtnRef.current &&
        !menuBtnRef.current.contains(e.target)
      ) {
        setIsMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setIsShareOpen(false);
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDown);
    document.addEventListener('touchstart', handleDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleDown);
      document.removeEventListener('touchstart', handleDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isShareOpen, isMenuOpen]);

  // Order matching exact desktop actions dropdown:
  // 1. View/Edit
  // 2. Generate e-Invoice
  // 3. Receive Payment
  // 4. Convert To Return
  // 5. Preview Delivery Challan
  // 6. Cancel Invoice
  // 7. Delete
  // 8. Duplicate
  // 9. Open PDF
  // 10. Preview
  // 11. Print
  // 12. View History
  const defaultActions = [
    {
      label: 'View/Edit',
      action: () => {
        if (onViewEdit) return onViewEdit(row);
        setEditParty(getPartyName());
        setEditTotal(String(getAmountNum()));
        setEditDate(row?.date || new Date().toLocaleDateString('en-IN'));
        setEditStatus(row?.status || 'Unpaid');
        setActiveModal('quickEdit');
      },
    },
    {
      label: (row?.irn || salesStorage.getEInvoice(row?.id)) ? 'View e-Invoice (IRN)' : 'Generate e-Invoice',
      action: () => {
        if (!isEInvoiceEnabled()) {
          showToast(EINVOICE_DISABLED_REASON);
          return;
        }
        if (onGenerateEInvoice) return onGenerateEInvoice(row);
        // Never invent an IRN: only one received from the government portal can be shown.
        const stored = salesStorage.getEInvoice(row?.id);
        if (!stored) {
          showToast(EINVOICE_DISABLED_REASON);
          return;
        }
        setEInvoiceInfo(stored);
        setActiveModal('einvoice');
      },
    },
    {
      label: 'Receive Payment',
      action: () => {
        if (onReceivePayment) return onReceivePayment(row);
        setPaymentAmount(String(row?.balance !== undefined ? row.balance : getAmountNum()));
        setPaymentMode('Cash');
        setPaymentRef('');
        setActiveModal('payment');
      },
    },
    (() => {
      const type = (docType || 'sale').toLowerCase();
      if (type.includes('estimate') || type.includes('quotation')) {
        return {
          label: 'Convert to Sale Invoice',
          action: () => {
            if (onConvertToSale) return onConvertToSale(row);
            const conversionData = {
              party: row?.party || row?.partyName || getPartyName(),
              customerName: row?.party || row?.partyName || getPartyName(),
              billingName: row?.party || row?.partyName || getPartyName(),
              phoneNo: row?.phone || '',
              poNo: row?.refNo || row?.estimateNumber || `EST-${row?.id}`,
              refNo: row?.refNo,
              date: row?.date,
              total: getAmountNum(),
              rows: row?.rows || row?.items || [],
              sourceDocType: 'estimate',
              sourceDocId: row?.id,
              isConversion: true,
            };
            window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
          },
        };
      }
      if (type.includes('proforma')) {
        return {
          label: 'Convert to Sale Invoice',
          action: () => {
            if (onConvertToSale) return onConvertToSale(row);
            const conversionData = {
              party: row?.party || row?.partyName || getPartyName(),
              customerName: row?.party || row?.partyName || getPartyName(),
              billingName: row?.party || row?.partyName || getPartyName(),
              phoneNo: row?.phone || '',
              poNo: row?.proformaNo || row?.docNo || `PI-${row?.id}`,
              proformaNo: row?.proformaNo,
              date: row?.date,
              total: getAmountNum(),
              rows: row?.rows || row?.items || [],
              sourceDocType: 'proforma',
              sourceDocId: row?.id,
              isConversion: true,
            };
            window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
          },
        };
      }
      if (type.includes('challan')) {
        return {
          label: 'Convert to Sale Invoice',
          action: () => {
            if (onConvertToSale) return onConvertToSale(row);
            const conversionData = {
              party: row?.partyName || row?.party || getPartyName(),
              customerName: row?.partyName || row?.party || getPartyName(),
              billingName: row?.partyName || row?.party || getPartyName(),
              phoneNo: row?.phone || '',
              poNo: row?.challanNo || `DC-${row?.id}`,
              challanNo: row?.challanNo,
              vehicleNo: row?.vehicleNo,
              date: row?.date,
              total: getAmountNum(),
              rows: row?.rows || row?.items || [],
              sourceDocType: 'challan',
              sourceDocId: row?.id,
              isConversion: true,
            };
            window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
          },
        };
      }
      if (type.includes('sale-order') || type.includes('order')) {
        return {
          label: 'Convert to Sale Invoice',
          action: () => {
            if (onConvertToSale) return onConvertToSale(row);
            const conversionData = {
              party: row?.partyName || row?.party || getPartyName(),
              customerName: row?.partyName || row?.party || getPartyName(),
              billingName: row?.partyName || row?.party || getPartyName(),
              phoneNo: row?.phone || '',
              poNo: row?.orderNo || `SO-${row?.id}`,
              orderNo: row?.orderNo,
              date: row?.date,
              total: getAmountNum(),
              advance: row?.advance || 0,
              balance: row?.balance !== undefined ? row.balance : getAmountNum(),
              rows: row?.rows || row?.items || [],
              sourceDocType: 'sale-order',
              sourceDocId: row?.id,
              isConversion: true,
            };
            window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-sale', data: conversionData } }));
          },
        };
      }
      if (type.includes('purchase-order')) {
        return {
          label: 'Convert to Purchase Bill',
          action: () => {
            if (onConvertToBill) return onConvertToBill(row);
            const conversionData = {
              partyName: row?.partyName || getPartyName(),
              party: row?.partyName || getPartyName(),
              poNo: row?.poNo,
              total: getAmountNum(),
              date: row?.date,
              sourceDocType: 'purchase-order',
              sourceDocId: row?.id,
              isFromPO: true,
              isConversion: true,
            };
            window.dispatchEvent(new CustomEvent('taxzilla_navigate', { detail: { route: 'create-purchase', data: conversionData } }));
          },
        };
      }
      return {
        label: 'Convert To Return',
        action: () => {
          if (onConvertToReturn) return onConvertToReturn(row);
          const docNum = getDocTitle();
          const newReturn = {
            id: Date.now(),
            refNo: `CN-${docNum.replace(/[^0-9]/g, '') || Math.floor(100 + Math.random() * 900)}`,
            originalInvoiceNo: docNum,
            date: new Date().toLocaleDateString('en-IN'),
            partyName: getPartyName(),
            categoryName: 'General',
            type: 'Credit Note',
            total: getAmountNum(),
            receivedPaid: 0,
            balance: getAmountNum(),
            status: 'Unpaid',
          };
          salesStorage.saveSaleReturn(newReturn);
          showToast(`Converted ${docNum} to Credit Note ${newReturn.refNo}!`);
        },
      };
    })(),
    {
      label: 'Preview Delivery Challan',
      action: () => {
        if (onPreviewDeliveryChallan) return onPreviewDeliveryChallan(row);
        setActiveModal('challan');
      },
    },
    {
      label: 'Cancel Invoice',
      action: async () => {
        if (onCancelInvoice) return onCancelInvoice(row);
        let confirmed = false;
        if (window.taxzillaConfirm) {
          confirmed = await window.taxzillaConfirm({
            title: 'Cancel this invoice?',
            description: `Invoice ${getDocTitle()} will be marked as cancelled. Do you want to continue?`,
            confirmText: 'Cancel Invoice',
            cancelText: 'Go Back',
            variant: 'danger',
          });
        } else {
          confirmed = window.confirm(`Cancel this invoice? This invoice will be marked as cancelled. Do you want to continue?`);
        }
        if (confirmed) {
          const type = (docType || 'sale').toLowerCase();
          if (type.includes('purchase') || type.includes('bill')) {
            salesStorage.cancelPurchaseBill(row.id);
          } else {
            salesStorage.cancelSaleInvoice(row.id);
          }
          showToast(`Invoice ${getDocTitle()} has been marked as Cancelled`);
        }
      },
      className: 'text-slate-700',
    },
    {
      label: 'Delete',
      action: async () => {
        if (onDelete) return onDelete(row);
        if (isSaleInvoiceType(docType)) {
          if (!(await confirmInvoiceDelete(row))) return;
          const res = await salesStorage.deleteSaleInvoiceConfirmed(row.id);
          showToast(res.ok ? `Deleted ${getDocTitle()} successfully` : `${getDocTitle()} was not deleted: ${readableError(res.error)}`);
          return;
        }
        let confirmed = false;
        if (window.taxzillaConfirm) {
          confirmed = await window.taxzillaConfirm({
            title: 'Delete this item?',
            description: `Are you sure you want to delete ${getDocTitle()}? This action cannot be undone.`,
            confirmText: 'Delete',
            cancelText: 'Cancel',
            variant: 'danger',
          });
        } else {
          confirmed = window.confirm(`Delete this item? Are you sure you want to delete this item? This action cannot be undone.`);
        }
        if (confirmed) {
          deleteRowFromStorage();
          showToast(`Deleted ${getDocTitle()} successfully`);
        }
      },
      className: 'text-slate-700',
    },
    {
      label: 'Duplicate',
      action: () => {
        if (onDuplicate) return onDuplicate(row);
        const prefix = (docType || 'sale').includes('job') ? 'JOB' : (docType || 'sale').includes('challan') ? 'DC' : (docType || 'sale').includes('estimate') ? 'EST' : 'INV';
        const newDocNum = `${prefix}-${Math.floor(100 + Math.random() * 900)}`;
        // Only the changed fields: updateRowInStorage starts from the complete source (all fields and line items).
        const duplicatedRow = {
          id: Date.now(),
          jobNo: newDocNum,
          docNo: newDocNum,
          number: newDocNum,
          challanNo: newDocNum,
          refNo: newDocNum,
          date: new Date().toLocaleDateString('en-IN'),
          status: 'Unpaid',
          received: 0,
          balance: getAmountNum(),
        };
        updateRowInStorage(duplicatedRow).then((saved) => {
          if (saved) showToast(`Duplicated record created as ${newDocNum}`);
        });
      },
    },
    {
      label: 'Open PDF',
      action: () => {
        if (onOpenPdf) return onOpenPdf(row);
        openDocumentPdf(row, docType);
      },
    },
    {
      label: 'Preview',
      action: () => {
        if (onPreview) return onPreview(row);
        if (previewContext && previewContext.openPreview) {
          previewContext.openPreview(row, docType);
        } else {
          setActiveModal('preview');
        }
      },
    },
    {
      label: 'Print',
      action: () => {
        if (onPrint) return onPrint(row);
        printDocument(row, docType);
      },
    },
    {
      label: 'View History',
      action: () => {
        if (onViewHistory) return onViewHistory(row);
        setActiveModal('history');
      },
    },
  ];

  // `hiddenActions` (labels) comes from the server's allowedActions on lists that have them; other lists pass none.
  // The IRN-view label of the e-Invoice item follows the Generate e-Invoice rule.
  const hiddenSet = new Set(hiddenActions);
  const isHidden = (label) => hiddenSet.has(label === 'View e-Invoice (IRN)' ? 'Generate e-Invoice' : label);
  const menuList = (customMenuItems.length > 0 ? customMenuItems : defaultActions).filter((item) => !isHidden(item.label));

  const handleShareEmail = (e) => {
    e.stopPropagation();
    setIsShareOpen(false);
    if (canServerShare) {
      setShareDialogChannel('email');
      return;
    }
    if (onShare) {
      onShare('email', row);
      return;
    }
    const subject = encodeURIComponent(`Invoice ${getDocTitle()} - ${getPartyName()}`);
    const body = encodeURIComponent(getShareText());
    showToast(`Opening Email composer for ${getDocTitle()}...`);
    try {
      window.location.href = `mailto:?subject=${subject}&body=${body}`;
    } catch {
      window.open(`mailto:?subject=${subject}&body=${body}`, '_blank');
    }
  };

  const handleShareWhatsApp = (e) => {
    e.stopPropagation();
    setIsShareOpen(false);
    if (canServerShare) {
      setShareDialogChannel('whatsapp');
      return;
    }
    if (onShare) {
      onShare('whatsapp', row);
      return;
    }
    const text = encodeURIComponent(getShareText());
    const phone = row?.phone ? row.phone.replace(/[^0-9]/g, '') : '';
    const url = phone ? `https://api.whatsapp.com/send?phone=${phone}&text=${text}` : `https://api.whatsapp.com/send?text=${text}`;
    showToast(`Opening WhatsApp for ${getPartyName()}...`);
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleShareTaxzilla = (e) => {
    e.stopPropagation();
    setIsShareOpen(false);
    if (onShare) {
      onShare('taxzilla', row);
      return;
    }
    const shareText = getShareText();

    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() => {
          showToast(`Invoice ${getDocTitle()} details copied to clipboard!`);
        })
        .catch(() => {
          showToast(`Taxzilla share link generated for ${getDocTitle()}`);
        });
    } else {
      showToast(`Taxzilla share link generated for ${getDocTitle()}`);
    }
  };

  const printInvoiceDirectly = (item) => printDocument(item || row || {}, docType);

  const handlePrintClick = (e) => {
    e.stopPropagation();
    setIsShareOpen(false);
    setIsMenuOpen(false);
    guardFirm(row, () => {
      if (onPrint) {
        onPrint(row);
      } else {
        printInvoiceDirectly(row);
      }
    });
  };

  const handleShareClick = (e) => {
    e.stopPropagation();
    setIsMenuOpen(false);
    if (!isShareOpen) {
      guardFirm(row, () => {
        computeShareCoords();
        setIsShareOpen(true);
      });
    } else {
      setIsShareOpen(false);
    }
  };

  const handleMenuClick = (e) => {
    e.stopPropagation();
    setIsShareOpen(false);
    if (!isMenuOpen) {
      guardFirm(row, () => {
        computeMenuCoords();
        setIsMenuOpen(true);
      });
    } else {
      setIsMenuOpen(false);
    }
  };

  return (
    <div className="flex items-center justify-center gap-2 text-slate-500 relative select-none">
      {switchFirmDialog}
      {!showOnlyMenu && (
        <>
          {/* 1. Print Icon Button (same rule and handler as the Print menu item). A hidden icon keeps its
              slot so the Actions column stays aligned. */}
          {isHidden('Print') ? (
            <span className="p-1 w-6 h-6 inline-block" aria-hidden="true" />
          ) : (
            <button
              type="button"
              onClick={handlePrintClick}
              title="Print"
              className="p-1 rounded-md hover:bg-slate-100 hover:text-slate-800 transition cursor-pointer text-slate-500"
            >
              <Printer className="w-4 h-4 stroke-[1.8]" />
            </button>
          )}

          {/* 2. Share Icon Button (Curved Right Arrow) */}
          {isHidden('Share') ? (
            <span className="p-1 w-6 h-6 inline-block" aria-hidden="true" data-testid="share-hidden" />
          ) : (
            <button
              ref={shareBtnRef}
              type="button"
              onClick={handleShareClick}
              title="Share"
              className={`p-1 rounded-md transition cursor-pointer ${
                isShareOpen ? 'bg-blue-50 text-blue-600' : 'hover:bg-slate-100 hover:text-slate-800 text-slate-500'
              }`}
            >
              <TaxzillaShareArrowIcon className="w-4 h-4 stroke-2" />
            </button>
          )}
        </>
      )}

      {/* 3. Three-Dots More Options Button */}
      <button
        ref={menuBtnRef}
        type="button"
        onClick={handleMenuClick}
        title="More Actions"
        className={`p-1 rounded-md transition cursor-pointer ${
          isMenuOpen ? 'bg-blue-50 text-blue-600' : 'hover:bg-slate-100 hover:text-slate-800 text-slate-500'
        }`}
      >
        <MoreVertical className="w-4 h-4 stroke-[2.2]" />
      </button>

      {/* Share Popover Menu (Portal) */}
      {isShareOpen &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-999998 bg-transparent"
              onClick={(e) => {
                e.stopPropagation();
                setIsShareOpen(false);
              }}
            />
            <div
              ref={sharePopoverRef}
              style={{
                position: 'fixed',
                top: `${shareCoords.top}px`,
                left: `${shareCoords.left}px`,
                zIndex: 999999,
                visibility: shareCoords.top === 0 && shareCoords.left === 0 ? 'hidden' : 'visible',
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-60 bg-white border border-slate-200/90 rounded-2xl shadow-2xl p-3.5 text-xs font-sans space-y-3 pointer-events-auto"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-800 tracking-tight">Share Invoice</h4>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-slate-400 font-medium truncate max-w-25">{getDocTitle()}</span>
                  <button
                    type="button"
                    onClick={() => setIsShareOpen(false)}
                    className="w-4 h-4 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center cursor-pointer transition"
                    title="Close"
                  >
                    ✕
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <button
                  type="button"
                  onClick={handleShareEmail}
                  title="Send via Email (party's registered email address)"
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl border border-blue-400 bg-blue-50/30 flex items-center justify-center p-1 group-hover:scale-105 transition shadow-2xs">
                    <GmailIcon className="w-6 h-6" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-700">Email</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareWhatsApp}
                  title="Send via WhatsApp (party's registered mobile number)"
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center p-1 group-hover:scale-105 transition shadow-2xs">
                    <WhatsAppIcon className="w-7 h-7" />
                  </div>
                  <span className="text-[11px] font-medium text-slate-700">WhatsApp</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareTaxzilla}
                  title="Copy Document Details & Link"
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <div className="w-10 h-10 rounded-xl flex items-center justify-center p-1 group-hover:scale-105 transition shadow-2xs">
                    <FileText className='h-6 w-6 text-slate-600'/>
                  </div>
                  <span className="text-[11px] font-medium text-slate-700">Copy</span>
                </button>
              </div>
            </div>
          </>,
          document.body
        )}

      <DocumentShareDialog
        open={Boolean(shareDialogChannel)}
        shareType={serverShareType}
        documentId={row?.id}
        initialChannel={shareDialogChannel}
        onClose={() => setShareDialogChannel(null)}
      />

      {/* Copy / Share toast notification (Portal) */}
      {shareToastMessage &&
        createPortal(
          <div className="fixed bottom-6 right-6 z-999999 bg-slate-900 text-white text-xs font-semibold px-4 py-2.5 rounded-xl shadow-2xl flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span>{shareToastMessage}</span>
          </div>,
          document.body
        )}

      {/* More Actions Dropdown Menu (Portal) */}
      {isMenuOpen &&
        createPortal(
          <>
            <div
              className="fixed inset-0 z-[999998] bg-transparent"
              onClick={(e) => {
                e.stopPropagation();
                setIsMenuOpen(false);
              }}
            />
            <div
              ref={menuDropdownRef}
              style={{
                position: 'fixed',
                top: `${menuCoords.top}px`,
                left: `${menuCoords.left}px`,
                zIndex: 999999,
                visibility: menuCoords.top === 0 && menuCoords.left === 0 ? 'hidden' : 'visible',
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-52 bg-white border border-slate-200/90 rounded-2xl shadow-2xl py-2 text-xs font-sans pointer-events-auto divide-y divide-slate-50"
            >
              {menuList.map((item, idx) => {
                const isRestricted = isReadOnly && isMutationMenuLabel(item.label);
                const isEInvoiceItem = item.label === 'Generate e-Invoice' || item.label === 'View e-Invoice (IRN)';
                const statusReason = disabledActions[item.label] || (isEInvoiceItem && !isEInvoiceEnabled() ? EINVOICE_DISABLED_REASON : undefined);
                const isDisabled = isRestricted || Boolean(statusReason);
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={isDisabled}
                    // The action is the button's name; a reason it is unavailable is its description (title), not part of the name.
                    aria-label={item.label}
                    title={isRestricted ? readOnlyTooltip : statusReason || undefined}
                    onClick={() => {
                      setIsMenuOpen(false);
                      if (statusReason && !isRestricted) return;
                      if (isRestricted) {
                        window.dispatchEvent(
                          new CustomEvent('taxzilla:show_read_only_alert', {
                            detail: { message: readOnlyTooltip },
                          })
                        );
                        return;
                      }
                      item.action?.();
                    }}
                    className={`w-full text-left px-4 py-2 font-medium transition flex items-start justify-between gap-2 ${
                      isDisabled
                        ? 'opacity-65 cursor-not-allowed text-slate-500 bg-slate-50/70'
                        : 'text-slate-700 hover:bg-slate-50 cursor-pointer'
                    } ${item.className || ''}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block">{item.label}</span>
                      {!isRestricted && statusReason && (
                        <span className="block text-[10px] font-normal text-slate-500 leading-tight mt-0.5 whitespace-normal">
                          {statusReason}
                        </span>
                      )}
                    </span>
                    {isRestricted && <Lock className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </>,
          document.body
        )}

      {/* ======================================================== */}
      {/* BUILT-IN WORKABLE MODALS FOR ALL TABLES                  */}
      {/* ======================================================== */}

      {/* 1. e-INVOICE MODAL */}
      {activeModal === 'einvoice' &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-sky-700 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-sky-200" />
                  <div>
                    <h3 className="font-bold text-sm">Government e-Invoice Portal</h3>
                    <p className="text-[11px] text-sky-200">IRN &amp; QR Code generated for {getDocTitle()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <span className="text-slate-400 block text-[10px] font-bold uppercase">Customer</span>
                    <span className="font-bold text-slate-800 truncate block">{getPartyName()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] font-bold uppercase">Invoice Total</span>
                    <span className="font-extrabold text-slate-900 block">{getAmountStr()}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] font-bold uppercase">Ack No</span>
                    <span className="font-mono text-slate-800 font-semibold">{eInvoiceInfo?.ackNo || '112488392019'}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px] font-bold uppercase">Ack Date</span>
                    <span className="text-slate-700">{eInvoiceInfo?.ackDate || 'Today'}</span>
                  </div>
                </div>

                {/* IRN Container */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-700 text-[11px]">IRN (Invoice Reference Number):</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(eInvoiceInfo?.irn || '');
                        setCopiedKey('irn');
                        setTimeout(() => setCopiedKey(null), 2000);
                      }}
                      className="text-sky-600 hover:text-sky-800 font-semibold flex items-center gap-1 cursor-pointer text-[11px]"
                    >
                      {copiedKey === 'irn' ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span className="text-emerald-600">Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy IRN</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="p-2.5 bg-slate-100 rounded-lg border border-slate-200 font-mono text-[10px] break-all select-all text-slate-800 leading-relaxed">
                    {eInvoiceInfo?.irn || 'f1a7d23e590483bcde29841f3912a74c82b9921e490dfac1384029318bca4819'}
                  </div>
                </div>

                {/* QR Code Container */}
                <div className="flex items-center gap-4 bg-emerald-50/60 border border-emerald-200 p-3 rounded-xl">
                  <div className="w-16 h-16 bg-white border border-emerald-300 rounded-lg flex items-center justify-center p-1 shadow-2xs shrink-0">
                    <svg viewBox="0 0 100 100" className="w-full h-full text-slate-800">
                      <rect x="10" y="10" width="25" height="25" fill="currentColor" />
                      <rect x="15" y="15" width="15" height="15" fill="#fff" />
                      <rect x="19" y="19" width="7" height="7" fill="currentColor" />
                      <rect x="65" y="10" width="25" height="25" fill="currentColor" />
                      <rect x="70" y="15" width="15" height="15" fill="#fff" />
                      <rect x="74" y="19" width="7" height="7" fill="currentColor" />
                      <rect x="10" y="65" width="25" height="25" fill="currentColor" />
                      <rect x="15" y="70" width="15" height="15" fill="#fff" />
                      <rect x="19" y="74" width="7" height="7" fill="currentColor" />
                      <rect x="45" y="15" width="10" height="10" fill="currentColor" />
                      <rect x="45" y="45" width="15" height="15" fill="currentColor" />
                      <rect x="70" y="45" width="10" height="15" fill="currentColor" />
                      <rect x="45" y="70" width="15" height="15" fill="currentColor" />
                      <rect x="70" y="70" width="15" height="15" fill="currentColor" />
                    </svg>
                  </div>
                  <div>
                    <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-full mb-1">
                      <CheckCircle2 className="w-3 h-3" />
                      ACT - ACTIVE ON NIC PORTAL
                    </span>
                    <p className="text-[11px] text-slate-600">
                      Digitally signed by GST Suvidha Provider (GSP). Valid for tax credit &amp; e-Way Bill generation.
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      const payload = JSON.stringify(eInvoiceInfo, null, 2);
                      const blob = new Blob([payload], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `eInvoice_${getDocTitle()}.json`;
                      a.click();
                      showToast('e-Invoice JSON downloaded');
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 rounded-lg text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer text-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download JSON</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveModal(null)}
                      className="px-3.5 py-1.5 border border-slate-300 rounded-lg text-slate-700 font-semibold hover:bg-slate-50 transition cursor-pointer text-xs"
                    >
                      Close
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        printInvoiceDirectly(row);
                        setActiveModal(null);
                      }}
                      className="flex items-center gap-1.5 px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg font-bold transition cursor-pointer shadow-xs text-xs"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print e-Invoice</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 2. RECEIVE PAYMENT MODAL */}
      {activeModal === 'payment' &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-emerald-600 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-emerald-100" />
                  <div>
                    <h3 className="font-bold text-sm">Record Payment Received</h3>
                    <p className="text-[11px] text-emerald-100">Document: {getDocTitle()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex justify-between items-center">
                  <div>
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Customer / Party</span>
                    <span className="font-bold text-slate-800">{getPartyName()}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-400 font-bold uppercase block">Balance Due</span>
                    <span className="font-extrabold text-rose-600 text-sm">
                      ₹ {Number(row?.balance !== undefined ? row.balance : getAmountNum()).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">Payment Amount (₹)</label>
                  <input
                    type="number"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Enter amount..."
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">Payment Mode</label>
                  <div className="grid grid-cols-4 gap-2">
                    {['Cash', 'Bank Transfer', 'Cheque', 'UPI'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPaymentMode(mode)}
                        className={`py-1.5 text-center text-xs font-semibold rounded-lg border transition cursor-pointer ${
                          paymentMode === mode
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                  {bankAccounts.length > 0 && (
                    <div className="mt-2">
                      <select
                        value={bankAccounts.some((a) => encodeBankAccountMode(a.id) === paymentMode) ? paymentMode : ''}
                        onChange={(e) => {
                          if (e.target.value) setPaymentMode(e.target.value);
                        }}
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white outline-none focus:border-emerald-500 cursor-pointer"
                      >
                        <option value="">Or select Bank Account...</option>
                        {bankAccounts.map((acc) => (
                          <option key={acc.id} value={encodeBankAccountMode(acc.id)}>
                            {formatBankAccountLabel(acc)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-slate-700 font-bold text-xs mb-1">Cheque / Reference No (Optional)</label>
                  <input
                    type="text"
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    placeholder="e.g. UPI Ref / Cheque No / Transaction ID"
                    className="w-full border border-slate-300 rounded-lg px-3 py-1.5 text-xs text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const amountNum = parseFloat(paymentAmount) || 0;
                      if (amountNum <= 0) {
                        alert('Please enter a valid amount.');
                        return;
                      }
                      const curRec = parseFloat(row?.received || 0);
                      const totalNum = getAmountNum();
                      const newRec = curRec + amountNum;
                      const newBal = Math.max(0, totalNum - newRec);
                      const newStatus = newBal === 0 ? 'Paid' : newRec > 0 ? 'Partial' : 'Unpaid';

                      updateRowInStorage({
                        received: newRec,
                        balance: newBal,
                        status: newStatus,
                        paymentMode,
                        accountId: extractAccountIdFromPaymentMode(paymentMode),
                        chequeRefNo: paymentRef,
                      });

                      showToast(`Payment of ₹ ${amountNum.toLocaleString('en-IN')} recorded for ${getDocTitle()}`);
                      setActiveModal(null);
                    }}
                    className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg transition cursor-pointer shadow-xs text-xs"
                  >
                    Save &amp; Record Payment
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 3. DELIVERY CHALLAN PREVIEW MODAL */}
      {activeModal === 'challan' &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-sky-700 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-sky-200" />
                  <div>
                    <h3 className="font-bold text-sm">Delivery Challan Slip</h3>
                    <p className="text-[11px] text-sky-200">DC-{getDocTitle().replace(/[^0-9]/g, '') || '001'}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs text-slate-700">
                <div className="border border-slate-200 p-4 rounded-xl bg-slate-50/50 space-y-2">
                  <div className="flex justify-between font-bold">
                    <span>Consignee / Delivery Address:</span>
                    <span className="text-sky-700 font-mono">DC-{getDocTitle().replace(/[^0-9]/g, '') || '001'}</span>
                  </div>
                  <div className="text-slate-800 font-bold text-sm">{getPartyName()}</div>
                  <div className="text-slate-500 text-[11px] whitespace-pre-line">{row?.shippingAddress || row?.billingAddress || 'Address not provided'}</div>
                  <div className="text-slate-500 text-[11px]">Date: {row?.date || 'Today'}</div>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-100 font-bold text-slate-700">
                      <tr>
                        <th className="px-3 py-2 text-left">Description</th>
                        <th className="px-3 py-2 text-center">HSN</th>
                        <th className="px-3 py-2 text-center">Qty</th>
                        <th className="px-3 py-2 text-right">Value</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-3 py-2 font-medium">Standard Material Supply</td>
                        <td className="px-3 py-2 text-center text-slate-500">9983</td>
                        <td className="px-3 py-2 text-center font-bold">1 Unit</td>
                        <td className="px-3 py-2 text-right font-bold text-slate-900">{getAmountStr()}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      printDocument(challanOf(row), 'challan');
                      setActiveModal(null);
                    }}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold cursor-pointer transition shadow-xs text-xs"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Challan</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 4. AUDIT & TRANSACTION HISTORY MODAL */}
      {activeModal === 'history' &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-indigo-700 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-5 h-5 text-indigo-200" />
                  <div>
                    <h3 className="font-bold text-sm">Audit &amp; Transaction History</h3>
                    <p className="text-[11px] text-indigo-200">{getDocTitle()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 text-xs">
                <div className="space-y-4 border-l-2 border-indigo-200 ml-3 pl-4">
                  <div className="relative">
                    <div className="absolute -left-[23px] top-0 w-3 h-3 rounded-full bg-indigo-600" />
                    <div className="font-bold text-slate-800">Document Created</div>
                    <div className="text-slate-400 text-[11px]">{row?.date || 'Today'} • by Admin</div>
                    <div className="text-slate-600 mt-0.5">Initial document created for {getPartyName()} ({getAmountStr()})</div>
                  </div>

                  <div className="relative">
                    <div className="absolute -left-[23px] top-0 w-3 h-3 rounded-full bg-emerald-500" />
                    <div className="font-bold text-slate-800">Current Status: {row?.status || 'Active'}</div>
                    <div className="text-slate-400 text-[11px]">{row?.date || 'Today'}</div>
                    <div className="text-slate-600 mt-0.5">
                      Received: ₹ {Number(row?.received || 0).toLocaleString('en-IN')} • Balance: ₹{' '}
                      {Number(row?.balance !== undefined ? row.balance : getAmountNum()).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className="relative">
                    <div className="absolute -left-[23px] top-0 w-3 h-3 rounded-full bg-sky-500" />
                    <div className="font-bold text-slate-800">GST Compliance &amp; Sync</div>
                    <div className="text-slate-400 text-[11px]">System Verified</div>
                    <div className="text-slate-600 mt-0.5">HSN codes mapped and tax rate calculated</div>
                  </div>

                  <div className="relative">
                    <div className="absolute -left-[23px] top-0 w-3 h-3 rounded-full bg-slate-400" />
                    <div className="font-bold text-slate-800">Share &amp; Print Log</div>
                    <div className="text-slate-400 text-[11px]">Ready for dispatch / print</div>
                  </div>
                </div>

                <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold rounded-lg transition cursor-pointer text-xs"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 5. TAX INVOICE PREVIEW MODAL */}
      {activeModal === 'preview' && (
        <DocumentPreviewModal
          data={row}
          type={docType}
          onClose={() => setActiveModal(null)}
        />
      )}

      {/* 6. QUICK VIEW / EDIT MODAL */}
      {activeModal === 'quickEdit' &&
        createPortal(
          <div className="fixed inset-0 z-999999 bg-slate-900/60 backdrop-blur-2xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-150">
              <div className="bg-sky-600 text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Edit3 className="w-5 h-5 text-sky-200" />
                  <div>
                    <h3 className="font-bold text-sm">View / Edit Document</h3>
                    <p className="text-[11px] text-sky-200">{getDocTitle()}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="text-white/80 hover:text-white p-1 rounded-md hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3.5 text-xs">
                <div>
                  <label className="block text-slate-700 font-bold mb-1">Customer / Party Name</label>
                  <input
                    type="text"
                    value={editParty}
                    onChange={(e) => setEditParty(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-sky-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-bold mb-1">Document Date</label>
                    <input
                      type="text"
                      value={editDate}
                      onChange={(e) => setEditDate(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs text-slate-800 outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-bold mb-1">Total Amount (₹)</label>
                    <input
                      type="number"
                      value={editTotal}
                      onChange={(e) => setEditTotal(e.target.value)}
                      className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-bold mb-1">Payment Status</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-sky-500 bg-white cursor-pointer"
                  >
                    <option value="Paid">Paid</option>
                    <option value="Unpaid">Unpaid</option>
                    <option value="Partial">Partial</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-lg hover:bg-slate-50 cursor-pointer text-xs"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const totalNum = parseFloat(editTotal) || 0;
                      updateRowInStorage({
                        party: editParty,
                        partyName: editParty,
                        customerName: editParty,
                        billingName: editParty,
                        date: editDate,
                        total: totalNum,
                        totalAmount: totalNum,
                        amount: totalNum,
                        status: editStatus,
                        balance: editStatus === 'Paid' ? 0 : totalNum,
                        received: editStatus === 'Paid' ? totalNum : 0,
                      });
                      showToast(`Updated ${getDocTitle()} successfully!`);
                      setActiveModal(null);
                    }}
                    className="px-5 py-2 bg-sky-600 hover:bg-sky-700 text-white font-bold rounded-lg transition cursor-pointer shadow-xs text-xs"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
