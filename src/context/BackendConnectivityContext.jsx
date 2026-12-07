import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { backendConnectivityManager, CONNECTIVITY_STATUS } from '../services/backendConnectivityManager';

export const BackendConnectivityContext = createContext(null);

export function BackendConnectivityProvider({ children }) {
  const [state, setState] = useState(() => backendConnectivityManager.getState());

  useEffect(() => {
    backendConnectivityManager.init();
    const unsubscribe = backendConnectivityManager.subscribe((newState) => {
      setState(newState);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const checkNow = useCallback(async () => {
    return backendConnectivityManager.checkHealthNow({ force: true });
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      checkNow,
      CONNECTIVITY_STATUS,
    }),
    [state, checkNow]
  );

  return (
    <BackendConnectivityContext.Provider value={value}>
      {children}
    </BackendConnectivityContext.Provider>
  );
}

export function useBackendConnectivity() {
  const ctx = useContext(BackendConnectivityContext);
  if (!ctx) {
    // Graceful fallback if called outside provider (e.g. in standalone tests)
    return {
      status: CONNECTIVITY_STATUS.CONNECTED,
      isConnected: true,
      isConnecting: false,
      isDisconnected: false,
      isReconnecting: false,
      isOffline: false,
      failureCount: 0,
      lastConnectedAt: null,
      nextRetryCountdown: 0,
      lastError: null,
      checkNow: async () => true,
    };
  }
  return ctx;
}
