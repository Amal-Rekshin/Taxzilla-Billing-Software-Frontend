import { AlertTriangle, ArrowLeft, Building2, Loader2, RefreshCw } from 'lucide-react';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { authStore } from '../../services/api';
import { useNavigate } from 'react-router-dom';
import useFullDocument from '../../hooks/useFullDocument';

/**
 * Wraps a document create/edit screen. When the screen is opened for a saved document (edit), a conversion or a
 * duplicate, the complete record is loaded by its ID first; the form mounts only once all fields and line items are
 * there, so it never initializes from the line-less list row or shows an empty form.
 *
 *   <DocumentHydrationGate editData={location.state?.editData} routeType="SALE_INVOICE">
 *     {(data) => <CreateSaleInvoiceFull editInvoiceData={data} />}
 *   </DocumentHydrationGate>
 */
export default function DocumentHydrationGate({ editData, routeType, children }) {
  const navigate = useNavigate();
  const auth = useAuth();
  const [switching, setSwitching] = useState(false);
  const [switchError, setSwitchError] = useState('');

  // A document opened from the "All Firms" / other-firm view of a list belongs to a firm other than the active one.
  // It is loaded, edited and saved only in its own firm, so the active firm switches first (never a cross-firm load).
  const activeFirmId = String(auth?.activeFirm?.id || authStore.getBusinessId?.() || '');
  const docFirmId = editData?.businessId ? String(editData.businessId) : '';
  const needsFirmSwitch = Boolean(docFirmId && activeFirmId && docFirmId !== activeFirmId && typeof auth?.switchFirm === 'function');
  const docFirmName = (auth?.firms || []).find((f) => String(f?.id) === docFirmId)?.name || 'its firm';

  const { status, data, error, retry } = useFullDocument(needsFirmSwitch ? null : editData || null, routeType);

  if (needsFirmSwitch) {
    const onSwitch = async () => {
      setSwitching(true);
      setSwitchError('');
      try {
        await auth.switchFirm(docFirmId);
      } catch (err) {
        setSwitchError(err?.message || 'Could not switch firm.');
      } finally {
        setSwitching(false);
      }
    };
    return (
      <div className="flex-1 flex items-center justify-center p-10 bg-slate-50" role="dialog" aria-labelledby="doc-firm-switch-title" data-testid="document-firm-switch">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <Building2 className="w-5 h-5 text-[#753C8D] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 id="doc-firm-switch-title" className="text-sm font-bold text-slate-900">Switch to {docFirmName}?</h3>
              <p className="text-xs text-slate-600 mt-1">
                This document belongs to {docFirmName}. Documents are opened and changed in the active firm, so the active
                firm will switch to {docFirmName} first.
              </p>
              {switchError && <p className="text-xs text-rose-600 mt-2" role="alert">{switchError} Nothing was changed.</p>}
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 mt-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              disabled={switching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <button
              type="button"
              onClick={onSwitch}
              disabled={switching}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#753C8D] text-white text-xs font-semibold hover:bg-[#602e75] cursor-pointer disabled:opacity-60"
            >
              {switching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Building2 className="w-3.5 h-3.5" />}
              {switching ? 'Switching…' : `Switch to ${docFirmName}`}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'loading') {
    return (
      <div className="flex-1 flex items-center justify-center p-10 bg-slate-50" role="status" aria-live="polite" data-testid="document-loading">
        <div className="flex items-center gap-2.5 text-sm text-slate-600 bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-xs">
          <Loader2 className="w-4 h-4 animate-spin text-[#753C8D]" />
          <span>Loading the saved document…</span>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="flex-1 flex items-center justify-center p-10 bg-slate-50" role="alert" data-testid="document-load-error">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900">The document could not be loaded</h3>
              <p className="text-xs text-slate-600 mt-1">
                {error?.message || 'The server did not return the document.'} Nothing was changed. Try again, or go back to the list.
              </p>
            </div>
          </div>
          <div className="flex items-center justify-end gap-2 mt-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#753C8D] text-white text-xs font-semibold hover:bg-[#602e75] cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children(data || null);
}
