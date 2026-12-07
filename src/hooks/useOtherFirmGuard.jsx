import React, { useCallback, useState } from 'react';
import AppConfirmationModal from '../components/common/AppConfirmationModal';
import { useAuth } from '../context/AuthContext';
import { authStore } from '../services/api';

/** Firm a list row belongs to ('' when unknown, e.g. a row of the active firm's local cache). */
export function rowFirmId(row) {
  return row?.businessId ? String(row.businessId) : '';
}

/** True when the row belongs to a firm other than the active one (possible in "All Firms" or another firm's view). */
export function isOtherFirmRow(row, activeFirmId) {
  const firm = rowFirmId(row);
  return Boolean(firm && activeFirmId && firm !== String(activeFirmId));
}

/**
 * Documents are opened, printed, shared and changed in the active firm (every request carries it). For a row of
 * another firm, `guard(row, action)` first asks to switch the active firm to that firm, switches through the server
 * (AuthContext.switchFirm, which re-checks access) and then runs the action. Rows of the active firm run at once.
 *
 *   const { guard, dialog } = useOtherFirmGuard();
 *   <button onClick={() => guard(row, () => onPrint(row))} />
 *   {dialog}
 */
export default function useOtherFirmGuard() {
  const auth = useAuth();
  const [pending, setPending] = useState(null); // { row, action, firmName }
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState('');

  const activeFirmId = String(auth?.activeFirm?.id || authStore.getBusinessId?.() || '');

  const firmName = useCallback(
    (id) => (auth?.firms || []).find((f) => String(f?.id) === String(id))?.name || 'the other firm',
    [auth?.firms]
  );

  const guard = useCallback(
    (row, action) => {
      if (!isOtherFirmRow(row, activeFirmId) || typeof auth?.switchFirm !== 'function') {
        action?.();
        return;
      }
      setError('');
      setPending({ row, action, firmName: firmName(rowFirmId(row)) });
    },
    [activeFirmId, auth, firmName]
  );

  const confirm = async () => {
    if (!pending) return;
    setSwitching(true);
    setError('');
    try {
      await auth.switchFirm(rowFirmId(pending.row));
      const { action } = pending;
      setPending(null);
      action?.();
    } catch (err) {
      setError(err?.message || 'Could not switch firm.');
    } finally {
      setSwitching(false);
    }
  };

  // Rendered inside table rows: clicks in the dialog must not reach the row's own click / double-click handlers.
  const stop = (e) => e.stopPropagation();
  const dialog = pending && (
    <span onClick={stop} onDoubleClick={stop} onMouseDown={stop} onKeyDown={stop}>
    <AppConfirmationModal
      isOpen={Boolean(pending)}
      variant="primary"
      title={`Switch to ${pending?.firmName || 'this firm'}?`}
      description={
        error
          ? `${error} Nothing was changed.`
          : `This document belongs to ${pending?.firmName || 'another firm'}. Documents are opened and changed in the active firm, so the active firm will switch to ${pending?.firmName || 'that firm'} first.`
      }
      confirmText={switching ? 'Switching…' : 'Switch firm'}
      cancelText="Cancel"
      isLoading={switching}
      onConfirm={confirm}
      onCancel={() => !switching && setPending(null)}
    />
    </span>
  );

  return { guard, dialog, activeFirmId, isOtherFirmRow: (row) => isOtherFirmRow(row, activeFirmId) };
}
