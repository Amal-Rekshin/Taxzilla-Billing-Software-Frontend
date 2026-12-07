import React, { useState } from 'react';
import AppConfirmationModal from '../components/common/AppConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { useReportAccessOverride } from '../features/reports/ReportAccessContext';
import { useAssignedFirms } from './useAssignedFirms';

/**
 * Firm selector of the reports. A report always shows the active firm, so the selector shows that firm; choosing
 * another one asks first and then switches the active firm through the server (which re-checks access), and every
 * report reloads. In the accountant portal the firm is fixed by the shared link.
 */
export default function useReportFirm() {
  const auth = useAuth();
  const { assignedFirms = [], activeFirm } = useAssignedFirms();
  const override = useReportAccessOverride();
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const name = (override ? override.firm?.name : activeFirm?.name) || 'All Firms';
  const firms = override ? [] : assignedFirms.filter((f) => f?.id && f?.name);
  const options = firms.length > 0 ? firms.map((f) => ({ value: String(f.id), label: f.name })) : [{ value: '', label: name }];
  const value = override ? '' : String(activeFirm?.id || '');

  const choose = (id) => {
    const firm = firms.find((f) => String(f.id) === String(id));
    if (!firm || String(firm.id) === value) return;
    setError('');
    setPending(firm);
  };

  const confirm = async () => {
    setBusy(true);
    setError('');
    try {
      await auth.switchFirm(pending.id);
      setPending(null);
    } catch (err) {
      setError(err?.message || 'Could not switch firm.');
    } finally {
      setBusy(false);
    }
  };

  const dialog = pending ? (
    <AppConfirmationModal
      isOpen
      variant="primary"
      title={`Switch to ${pending.name}?`}
      description={error ? `${error} Nothing was changed.` : `Reports show the active firm. The whole app will switch to ${pending.name}.`}
      confirmText={busy ? 'Switching…' : 'Switch firm'}
      cancelText="Cancel"
      isLoading={busy}
      onConfirm={confirm}
      onCancel={() => !busy && setPending(null)}
    />
  ) : null;

  return { name, value, options, choose, dialog };
}
