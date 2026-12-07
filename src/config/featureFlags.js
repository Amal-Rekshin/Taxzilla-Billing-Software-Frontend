import { env } from './env';

// Build-time feature flags (Vite env). Everything here defaults to OFF so unfinished/mock
// integrations can never reach production by accident.

/**
 * e-Invoice (IRN) generation. There is no NIC/GSP integration yet, so any IRN produced in the
 * browser would be fake. Enable only with VITE_EINVOICE_ENABLED=true once a real provider is wired.
 */
export const EINVOICE_DISABLED_REASON = 'e-Invoice integration not configured';

export function isEInvoiceEnabled() {
  return env.eInvoiceEnabled;
}
