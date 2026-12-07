import React, { useEffect, useState, useRef } from 'react';
import { WifiOff, RefreshCw, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { useBackendConnectivity } from '../../context/BackendConnectivityContext';

/**
 * Professional, Non-blocking Backend Connection Status Indicator.
 * 
 * - Appears cleanly when backend is DISCONNECTED or RECONNECTING.
 * - Shows countdown to next backoff probe (1s, 2s, 4s, 8s, 15s).
 * - Allows immediate "Retry Now" click.
 * - Non-blocking: users can still navigate and view already-cached workspace data.
 * - Shows a reassuring success badge for 3.5 seconds upon reconnection, then auto-hides.
 */
export default function BackendConnectionIndicator() {
  const {
    status,
    isConnected,
    isDisconnected,
    isReconnecting,
    nextRetryCountdown,
    failureCount,
    checkNow,
  } = useBackendConnectivity();

  const [showRestored, setShowRestored] = useState(false);
  const wasOfflineRef = useRef(false);
  const restoredTimerRef = useRef(null);

  // Track offline transitions with a ref to avoid premature effect-cleanup cancellation
  useEffect(() => {
    if (isDisconnected || isReconnecting) {
      wasOfflineRef.current = true;
      setShowRestored(false);
      if (restoredTimerRef.current) {
        clearTimeout(restoredTimerRef.current);
        restoredTimerRef.current = null;
      }
    } else if (isConnected && wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowRestored(true);
      if (restoredTimerRef.current) clearTimeout(restoredTimerRef.current);
      restoredTimerRef.current = setTimeout(() => {
        setShowRestored(false);
        restoredTimerRef.current = null;
      }, 3500);
    }
  }, [isConnected, isDisconnected, isReconnecting]);

  // Secondary listener on global reconnection event
  useEffect(() => {
    const handleReconnected = () => {
      setShowRestored(true);
      if (restoredTimerRef.current) clearTimeout(restoredTimerRef.current);
      restoredTimerRef.current = setTimeout(() => {
        setShowRestored(false);
        restoredTimerRef.current = null;
      }, 3500);
    };

    window.addEventListener('taxzilla:backend_reconnected', handleReconnected);
    return () => {
      window.removeEventListener('taxzilla:backend_reconnected', handleReconnected);
      if (restoredTimerRef.current) {
        clearTimeout(restoredTimerRef.current);
        restoredTimerRef.current = null;
      }
    };
  }, []);

  // Don't render anything if connected and not showing restored banner
  if (isConnected && !showRestored) {
    return null;
  }

  // Temporary "Connection Restored" toast
  if (showRestored) {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="backend-connection-restored"
        className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-4 py-2 bg-emerald-600 text-white rounded-full shadow-lg border border-emerald-500 text-xs font-semibold animate-in fade-in slide-in-from-top-3 duration-300"
      >
        <CheckCircle2 className="w-4 h-4 shrink-0 text-white animate-pulse" />
        <span>Connection restored. All services online.</span>
        <button
          type="button"
          onClick={() => {
            if (restoredTimerRef.current) {
              clearTimeout(restoredTimerRef.current);
              restoredTimerRef.current = null;
            }
            setShowRestored(false);
          }}
          className="ml-1 p-0.5 hover:bg-emerald-700/80 rounded-full transition cursor-pointer text-emerald-100 hover:text-white"
          title="Dismiss"
          aria-label="Dismiss banner"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      aria-live="assertive"
      data-testid="backend-connection-warning"
      className="fixed bottom-4 right-4 z-50 max-w-[calc(100vw-2rem)] bg-slate-900/95 backdrop-blur-md text-white rounded-full shadow-lg border border-rose-500/40 pl-3 pr-1.5 py-1.5 flex items-center gap-2 text-xs animate-in fade-in slide-in-from-bottom-3 duration-200"
    >
      {isReconnecting ? (
        <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin text-amber-400" />
      ) : (
        <WifiOff className="w-3.5 h-3.5 shrink-0 text-rose-400" />
      )}

      <span className="font-medium text-slate-100 whitespace-nowrap">
        {isReconnecting ? 'Reconnecting...' : 'Unable to Connect to Server'}
      </span>

      {!isReconnecting && nextRetryCountdown > 0 && (
        <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap">
          ({nextRetryCountdown}s)
        </span>
      )}

      <button
        type="button"
        onClick={() => checkNow()}
        disabled={isReconnecting}
        className="ml-0.5 px-2.5 py-1 text-[11px] font-semibold rounded-full bg-rose-600 hover:bg-rose-500 active:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white transition cursor-pointer flex items-center gap-1 shrink-0"
      >
        <RefreshCw className={`w-3 h-3 ${isReconnecting ? 'animate-spin' : ''}`} />
        <span>{isReconnecting ? 'Checking' : 'Retry Now'}</span>
      </button>
    </div>
  );
}
