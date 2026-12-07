/**
 * Centralized Frontend Environment Configuration (Single Source of Truth).
 *
 * Every runtime/build-time environment variable in Taxzilla-Frontend is read here
 * using static `import.meta.env.VITE_*` property accesses (so Vite only inlines
 * explicitly referenced public variables and never leaks unreferenced env keys).
 *
 * Components, services, and utilities must import from this module instead of
 * reading `import.meta.env` directly.
 */

const readMetaEnv = () => (typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : {});

export const env = {
  get mode() {
    return readMetaEnv().MODE || 'development';
  },
  get isTestMode() {
    return this.mode === 'test';
  },
  get apiBaseUrl() {
    return (readMetaEnv().VITE_API_BASE_URL || '').trim();
  },
  get backendUrl() {
    const m = readMetaEnv();
    const explicit = (m.VITE_BACKEND_URL || m.VITE_API_BASE_URL || '').trim();
    if (explicit) return explicit.replace(/\/+$/, '');
    if (this.mode === 'production' && typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    const port = (m.VITE_BACKEND_PORT || '8080').trim();
    return `http://localhost:${port}`;
  },
  get sharedReportsApiBaseUrl() {
    return (readMetaEnv().VITE_SHARED_REPORTS_API_BASE_URL || '').trim();
  },
  get appTitle() {
    return (readMetaEnv().VITE_APP_TITLE || 'Taxzilla Billing').trim();
  },
  get razorpayCheckoutUrl() {
    return (readMetaEnv().VITE_RAZORPAY_CHECKOUT_URL || 'https://checkout.razorpay.com/v1/checkout.js').trim();
  },
  get eInvoiceEnabled() {
    return String(readMetaEnv().VITE_EINVOICE_ENABLED ?? '').toLowerCase() === 'true';
  },
  get developerEmail() {
    return (readMetaEnv().VITE_DEVELOPER_EMAIL || '').trim();
  },
  get ownerEmail() {
    return (readMetaEnv().VITE_OWNER_EMAIL || '').trim();
  },
  get superAdminEmail() {
    const m = readMetaEnv();
    return (m.VITE_SUPERADMIN_EMAIL || m.VITE_SUPER_ADMIN_EMAIL || '').trim();
  },
  get adminEmail() {
    return (readMetaEnv().VITE_ADMIN_EMAIL || '').trim();
  },
  get staffEmail() {
    return (readMetaEnv().VITE_STAFF_EMAIL || '').trim();
  },
};

export default env;
