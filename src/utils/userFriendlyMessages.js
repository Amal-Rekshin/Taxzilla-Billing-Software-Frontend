/**
 * TAXZILLA - USER-FRIENDLY BUSINESS MESSAGING UTILITY
 * 
 * Centralized normalizer and translator that transforms technical error strings,
 * HTTP status codes, SQL/DB errors, Java exceptions, and network codes into
 * clear, polite, and actionable business language.
 */

// Known machine error codes to human business messages
const CODE_TO_MESSAGE = {
  FORBIDDEN: "You don't have permission to perform this action.",
  UNAUTHORIZED: "Your session has expired. Please log in again.",
  UNAUTHORIZED_ACCESS: "You don't have permission to view this information.",
  NOT_FOUND: "The requested information could not be found.",
  INTERNAL_SERVER_ERROR: "Something went wrong. Please try again later.",
  NETWORK_ERROR: "Unable to connect. Please check your internet connection.",
  DATABASE_UNAVAILABLE: "We're temporarily unable to process your request. Please try again shortly.",
  DUPLICATE_RESOURCE: "This information already exists.",
  FOREIGN_KEY_CONFLICT: "This record is being used elsewhere and cannot be deleted.",
  VALIDATION_FAILED: "Please check the highlighted fields.",
  INVALID_CREDENTIALS: "Invalid email or password. Please verify your credentials and try again.",
  IP_NOT_ALLOWED: "Access denied from your IP address. Your current IP is not in the allowed IP list.",
  INSUFFICIENT_STOCK: "Not enough stock available for this sale.",
  SUBSCRIPTION_EXPIRED: "Your plan has expired. Renew your plan to continue.",
  ORG_EXPIRED_READ_ONLY: "Your current plan does not allow editing. Please choose a plan to continue using all features.",
  SUPER_ADMIN_SUBSCRIPTION_EXPIRED: "Your current plan does not allow editing. Please choose a plan to continue using all features.",
  PAYMENT_VERIFICATION_FAILED: "We couldn't verify your payment. Please check the payment status and try again.",
  PAYMENT_GATEWAY_AUTH_FAILED: "Invalid payment gateway credentials. Please verify your Key ID and Key Secret in settings.",
  PAYMENTS_ALLOCATED: "This invoice already has payments recorded against it. Remove or adjust payments before changing it.",
  INVOICE_CANCELLED: "This invoice is cancelled and cannot be modified.",
  CONCURRENT_UPDATE: "This record was updated by another team member. Please refresh to see the latest version.",
  TRANSACTION_CONFLICT: "The operation could not be saved because of a conflicting record. Please refresh and try again.",
  APPROVAL_REQUIRED: "This operation requires supervisor approval before it can proceed.",
  MAINTENANCE: "Taxzilla is currently undergoing scheduled maintenance. Please check back shortly.",
};

// Regex patterns to detect and transform technical phrases
const TECHNICAL_PATTERNS = [
  // HTTP status codes
  { test: /403\s*(forbidden)?/i, msg: "You don't have permission to perform this action." },
  { test: /404\s*(not found)?/i, msg: "The requested information could not be found." },
  { test: /500\s*(internal server error)?/i, msg: "Something went wrong. Please try again later." },
  { test: /50[234]\s*(bad gateway|gateway timeout|service unavailable)?/i, msg: "We're temporarily unable to reach the service. Please try again shortly." },
  { test: /request failed with status (code )?403/i, msg: "You don't have permission to perform this action." },
  { test: /request failed with status (code )?404/i, msg: "The requested information could not be found." },
  { test: /request failed with status (code )?500/i, msg: "Something went wrong. Please try again later." },
  { test: /request failed with status (code )?50[234]/i, msg: "We're temporarily unable to reach the service. Please try again shortly." },
  { test: /failed to load resource.*status of 403/i, msg: "You don't have permission to view this information." },

  // Network / Connection
  { test: /network error|failed to fetch|econnrefused|err_network|net::err/i, msg: "Unable to connect. Please check your internet connection." },
  { test: /backend service is currently unreachable/i, msg: "Unable to connect to the server. Please check your network connection." },
  { test: /timeout of \d+ms exceeded|request timed out/i, msg: "The server took too long to respond. Please try again." },

  // Database / SQL / Constraints
  { test: /violates foreign key constraint|is still referenced from table/i, msg: "This record is being used elsewhere and cannot be deleted." },
  { test: /duplicate key value violates unique constraint|key \(phone\).*already exists/i, msg: "A user with this phone number already exists." },
  { test: /duplicate key value violates unique constraint|key \(email\).*already exists/i, msg: "A user with this email address already exists." },
  { test: /duplicate key|unique constraint/i, msg: "This information already exists." },
  { test: /database connection failed|hikari|could not open connection|connection to .* failed/i, msg: "We're temporarily unable to process your request. Please try again shortly." },
  { test: /relation ".*" does not exist|syntax error at or near/i, msg: "Something went wrong while processing your request. Please try again later." },
  { test: /objectoptimisticlockingfailureexception/i, msg: "This record was updated by another team member. Please refresh to see the latest version." },

  // Java / Backend Exceptions
  { test: /nullpointerexception|null pointer/i, msg: "Something went wrong. Please try again later." },
  { test: /constraintviolationexception|methodargumentnotvalidexception/i, msg: "Please check the highlighted fields." },
  { test: /bad credentials/i, msg: "Invalid email or password. Please verify your credentials and try again." },
  { test: /access denied|accessdeniedexception/i, msg: "You don't have permission to perform this action." },
  { test: /jwt expired|token expired|authentication required/i, msg: "Your session has expired. Please log in again." },

  // JSON parsing
  { test: /unexpected token.*json|json\.parse|cannot deserialize/i, msg: "The submitted data could not be processed. Please check your inputs and try again." },

  // Business operations
  { test: /insufficient stock|out of stock|negative stock/i, msg: "Not enough stock available for this sale." },
  { test: /subscription expired|subscription has expired/i, msg: "Your plan has expired. Renew your plan to continue." },
  { test: /read-only mode|access temporarily limited/i, msg: "Your current plan does not allow editing. Please choose a plan to continue using all features." },
  { test: /payment verification failed|invalid signature/i, msg: "We couldn't verify your payment. Please check the payment status and try again." }
];

/**
 * Strips code prefixes like "PAYMENT_REQUIRED: ..." or "ERROR: ..."
 */
function stripCodePrefix(message) {
  if (typeof message !== 'string') return '';
  return message.replace(/^[A-Z0-9_]{3,30}:\s*/, '').trim();
}

/**
 * Checks if a message looks like a raw technical error or stack trace
 */
function isTechnicalString(str) {
  if (typeof str !== 'string') return false;
  return (
    str.includes('Exception') ||
    str.includes('Error:') ||
    str.includes('at ') || // stack trace
    str.includes('org.postgresql') ||
    str.includes('org.hibernate') ||
    str.includes('org.springframework') ||
    str.includes('java.') ||
    str.includes('com.taxzilla') ||
    str.includes('SQL') ||
    str.includes('jdbc:') ||
    str.includes('SELECT ') ||
    str.includes('INSERT INTO') ||
    str.includes('UPDATE ') ||
    str.includes('DELETE FROM') ||
    str.includes('NullPointer') ||
    /status (code )?\d{3}/i.test(str)
  );
}

/**
 * Converts any Error, Axios error, backend API response, or string into a
 * clean, professional, human-understandable business message.
 * 
 * @param {any} err - The error caught (Error instance, response data object, or string)
 * @param {string} [fallback] - Optional custom fallback message
 * @returns {string} User-friendly message
 */
export function getUserFriendlyErrorMessage(err, fallback = "Something went wrong. Please try again.") {
  if (!err) return fallback;

  // 1. Check for structured code in backend error response DTO
  const code = err.data?.code || err.response?.data?.code || err.code;
  if (code === 'IP_NOT_ALLOWED') {
    const detailedMsg = err.data?.message || err.response?.data?.message || err.message;
    if (detailedMsg && typeof detailedMsg === 'string' && !isTechnicalString(detailedMsg)) {
      return detailedMsg;
    }
    return CODE_TO_MESSAGE.IP_NOT_ALLOWED;
  }
  if (code && CODE_TO_MESSAGE[code]) {
    return CODE_TO_MESSAGE[code];
  }

  // 2. Extract message text candidate
  let raw = '';
  if (typeof err === 'string') {
    raw = err;
  } else if (err.data?.message) {
    raw = err.data.message;
  } else if (err.response?.data?.message) {
    raw = err.response.data.message;
  } else if (err.response?.data?.error && typeof err.response.data.error === 'string') {
    raw = err.response.data.error;
  } else if (err.message) {
    raw = err.message;
  }

  if (!raw || typeof raw !== 'string') {
    return fallback;
  }

  // 3. Check for specific status code mapping
  const status = err.status || err.response?.status;
  if (status === 403) {
    return "You don't have permission to perform this action.";
  }
  if (status === 404) {
    return "The requested information could not be found.";
  }
  if (status === 401 && !raw.toLowerCase().includes('password')) {
    return "Your session has expired. Please log in again.";
  }
  if (status >= 500 && isTechnicalString(raw)) {
    return "Something went wrong. Please try again later.";
  }

  // 4. Test against known regex patterns
  for (const pattern of TECHNICAL_PATTERNS) {
    if (pattern.test.test(raw)) {
      return pattern.msg;
    }
  }

  // 5. Clean up any code prefix
  const cleaned = stripCodePrefix(raw);

  // 6. If it still contains raw technical details, return safe fallback
  if (isTechnicalString(cleaned)) {
    return "Something went wrong. Please try again later.";
  }

  // 7. Return clean message
  return cleaned || fallback;
}

/**
 * Standard confirmation dialog configurations for major actions
 */
export const CONFIRM_CONFIGS = {
  delete: (itemName = 'this item') => ({
    title: 'Delete this item?',
    description: `Are you sure you want to delete ${itemName}? This action cannot be undone.`,
    confirmText: 'Delete',
    cancelText: 'Cancel',
    variant: 'danger',
  }),
  logout: () => ({
    title: 'Log out?',
    description: 'Are you sure you want to log out of your account?',
    confirmText: 'Log out',
    cancelText: 'Cancel',
    variant: 'danger',
  }),
  cancelInvoice: (invoiceNo) => ({
    title: 'Cancel this invoice?',
    description: invoiceNo
      ? `Invoice ${invoiceNo} will be marked as cancelled. Stock and ledger entries will be reversed. Do you want to continue?`
      : 'This invoice will be marked as cancelled. Do you want to continue?',
    confirmText: 'Cancel Invoice',
    cancelText: 'Go Back',
    variant: 'danger',
  }),
  payment: () => ({
    title: 'Confirm Payment',
    description: 'Please verify the payment details before continuing.',
    confirmText: 'Confirm Payment',
    cancelText: 'Go Back',
    variant: 'primary',
  }),
  revokeSession: () => ({
    title: 'Revoke this session?',
    description: 'This device will be logged out immediately. Do you want to continue?',
    confirmText: 'Revoke Session',
    cancelText: 'Cancel',
    variant: 'danger',
  }),
  discardChanges: () => ({
    title: 'Discard unsaved changes?',
    description: 'You have unsaved changes that will be lost if you leave this page. Do you want to discard them?',
    confirmText: 'Discard Changes',
    cancelText: 'Keep Editing',
    variant: 'warning',
  })
};

export default {
  getUserFriendlyErrorMessage,
  CONFIRM_CONFIGS,
};
