import { useState, useEffect } from 'react';
import accountsStorage from '../utils/accountsStorage';

/**
 * Reactively returns the current firm's bank accounts from accountsStorage,
 * syncing from the backend on mount if not yet loaded.
 */
export function useBankAccounts() {
  const [bankAccounts, setBankAccounts] = useState(() => accountsStorage.getBankAccounts() || []);

  useEffect(() => {
    const refresh = () => {
      setBankAccounts(accountsStorage.getBankAccounts() || []);
    };
    window.addEventListener(accountsStorage.EVENT_NAME, refresh);

    if ((accountsStorage.getAccounts() || []).length === 0) {
      accountsStorage.syncFromBackend().then(refresh).catch(() => {});
    }

    return () => {
      window.removeEventListener(accountsStorage.EVENT_NAME, refresh);
    };
  }, []);

  return bankAccounts;
}

export default useBankAccounts;
