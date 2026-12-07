import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import AppToastContainer from '../components/common/AppToastContainer';
import AppConfirmationModal from '../components/common/AppConfirmationModal';
import { getUserFriendlyErrorMessage } from '../utils/userFriendlyMessages';

const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [confirmationState, setConfirmationState] = useState(null);
  const activeMessagesRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((message, type = 'info', title = null, duration = 4000) => {
    if (!message) return null;
    const cleanMessage = getUserFriendlyErrorMessage(message);

    // Deduplication: prevent showing identical message within 2.5 seconds
    const now = Date.now();
    const lastSeen = activeMessagesRef.current.get(cleanMessage);
    if (lastSeen && now - lastSeen < 2500) {
      return null;
    }
    activeMessagesRef.current.set(cleanMessage, now);

    const id = `toast-${now}-${Math.random().toString(36).substr(2, 5)}`;
    const newToast = { id, message: cleanMessage, type, title };

    setToasts((prev) => [...prev.slice(-4), newToast]); // keep max 5 toasts

    if (duration > 0) {
      setTimeout(() => {
        dismissToast(id);
      }, duration);
    }
    return id;
  }, [dismissToast]);

  const notify = useMemo(() => ({
    success: (msg, title = 'Success') => addToast(msg, 'success', title),
    error: (msg, title = 'Error') => addToast(msg, 'error', title, 5000),
    warning: (msg, title = 'Warning') => addToast(msg, 'warning', title, 4500),
    info: (msg, title = 'Note') => addToast(msg, 'info', title),
    dismiss: dismissToast,
  }), [addToast, dismissToast]);

  const confirm = useCallback((options) => {
    return new Promise((resolve) => {
      setConfirmationState({
        ...options,
        onConfirm: () => {
          setConfirmationState(null);
          resolve(true);
        },
        onCancel: () => {
          setConfirmationState(null);
          resolve(false);
        },
      });
    });
  }, []);

  // Listen to global events for non-React services
  useEffect(() => {
    const handleGlobalToast = (e) => {
      const { message, type = 'info', title = null } = e.detail || {};
      if (message) addToast(message, type, title);
    };

    const handleGlobalConfirm = (e) => {
      const { title, description, confirmText, cancelText, variant, onConfirm, onCancel } = e.detail || {};
      confirm({ title, description, confirmText, cancelText, variant }).then((confirmed) => {
        if (confirmed) {
          onConfirm?.();
        } else {
          onCancel?.();
        }
      });
    };

    window.addEventListener('taxzilla:toast', handleGlobalToast);
    window.addEventListener('taxzilla:confirm', handleGlobalConfirm);

    // Global helper registration
    window.taxzillaNotify = notify;
    window.taxzillaConfirm = confirm;

    return () => {
      window.removeEventListener('taxzilla:toast', handleGlobalToast);
      window.removeEventListener('taxzilla:confirm', handleGlobalConfirm);
      if (window.taxzillaNotify === notify) delete window.taxzillaNotify;
      if (window.taxzillaConfirm === confirm) delete window.taxzillaConfirm;
    };
  }, [addToast, confirm, notify]);

  return (
    <NotificationContext.Provider value={{ notify, confirm }}>
      {children}
      <AppToastContainer toasts={toasts} onDismiss={dismissToast} />
      {confirmationState && (
        <AppConfirmationModal
          isOpen={Boolean(confirmationState)}
          title={confirmationState.title}
          description={confirmationState.description}
          details={confirmationState.details}
          notice={confirmationState.notice}
          confirmText={confirmationState.confirmText}
          cancelText={confirmationState.cancelText}
          variant={confirmationState.variant}
          isLoading={confirmationState.isLoading}
          onConfirm={confirmationState.onConfirm}
          onCancel={confirmationState.onCancel}
        />
      )}
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    // Graceful fallback if outside provider
    return {
      notify: {
        success: (msg) => console.log('[Success]', msg),
        error: (msg) => console.error('[Error]', msg),
        warning: (msg) => console.warn('[Warning]', msg),
        info: (msg) => console.info('[Info]', msg),
        dismiss: () => {},
      },
      confirm: async () => window.confirm('Are you sure you want to proceed?'),
    };
  }
  return ctx;
}

export default NotificationContext;
