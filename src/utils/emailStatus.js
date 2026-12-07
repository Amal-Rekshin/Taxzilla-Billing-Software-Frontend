// What each saved delivery status really means. "Accepted" is as far as a mail server reports; it is not inbox delivery.
export const EMAIL_STATUS_LABELS = {
  ALL: 'All',
  SUCCESS: 'Accepted by mail server',
  SENT: 'Accepted by mail server',
  PENDING: 'Queued',
  RETRYING: 'Retry pending',
  FAILED: 'Failed',
  SKIPPED: 'Not sent (turned off)',
};

export const EMAIL_LOG_FILTERS = ['ALL', 'SUCCESS', 'RETRYING', 'FAILED', 'SKIPPED'];

export const emailStatusLabel = (status) => EMAIL_STATUS_LABELS[status] || status || '-';

export const isEmailAccepted = (status) => status === 'SUCCESS' || status === 'SENT';
