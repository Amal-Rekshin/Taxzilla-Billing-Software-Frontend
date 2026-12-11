// Port 587 speaks STARTTLS and port 465 speaks direct SSL; mixing them fails before login.
export const STARTTLS_PORT = 587;
export const SSL_PORT = 465;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HOST_RE = /^[a-zA-Z0-9.-]+$/;

export const EMPTY_SMTP_FORM = {
  host: '',
  port: '',
  username: '',
  password: '',
  fromName: '',
  fromEmail: '',
  replyToEmail: '',
  useTls: false,
  useSsl: false,
  timeoutMs: '',
  active: false,
  hasPassword: false,
};

export function mapSmtpConfigResponse(res) {
  if (!res || (!res.configured && !res.id)) {
    return { ...EMPTY_SMTP_FORM };
  }
  return {
    host: res.host || '',
    port: res.port ?? '',
    username: res.username || '',
    password: '',
    fromName: res.fromName || '',
    fromEmail: res.fromEmail || '',
    replyToEmail: res.replyToEmail || '',
    useTls: res.useTls === true,
    useSsl: res.useSsl === true,
    timeoutMs: res.timeoutMs ?? '',
    active: res.active === true,
    hasPassword: res.hasPassword === true,
  };
}

export function withSmtpPort(form, port) {
  const n = Number(port);
  if (n === STARTTLS_PORT) return { ...form, port, useTls: true, useSsl: false };
  if (n === SSL_PORT) return { ...form, port, useTls: false, useSsl: true };
  return { ...form, port };
}

export function withStartTls(form, checked) {
  if (!checked) return withSmtpPort({ ...form, useTls: false }, form.port);
  const port = Number(form.port) === SSL_PORT ? STARTTLS_PORT : form.port;
  return { ...form, port, useTls: true, useSsl: false };
}

export function withDirectSsl(form, checked) {
  if (!checked) return withSmtpPort({ ...form, useSsl: false }, form.port);
  const port = Number(form.port) === STARTTLS_PORT ? SSL_PORT : form.port;
  return { ...form, port, useTls: false, useSsl: true };
}

export function validateSmtpForm(form, { requireAll = Boolean(form?.active) } = {}) {
  const host = (form?.host || '').trim();
  const portStr = String(form?.port ?? '').trim();
  const port = portStr ? Number(portStr) : null;
  const username = (form?.username || '').trim();
  const password = (form?.password || '').trim();
  const hasPassword = Boolean(password) || Boolean(form?.hasPassword);
  const fromName = (form?.fromName || '').trim();
  const fromEmail = (form?.fromEmail || '').trim();
  const replyToEmail = (form?.replyToEmail || '').trim();
  const timeoutStr = String(form?.timeoutMs ?? '').trim();
  const timeoutMs = timeoutStr ? Number(timeoutStr) : null;
  const useTls = Boolean(form?.useTls);
  const useSsl = Boolean(form?.useSsl);

  if (requireAll) {
    if (!host) return 'SMTP Server Host is required.';
    if (!portStr) return 'SMTP Port is required.';
    if (!username) return 'SMTP Username is required.';
    if (!hasPassword) return 'SMTP Password / App Password is required.';
    if (!fromName) return 'Sender Display Name is required.';
    if (!fromEmail) return 'Sender Email Address is required.';
    if (!timeoutStr) return 'Connection Timeout is required.';
  }

  if (host && (host.includes('://') || !HOST_RE.test(host))) {
    return 'SMTP Server Host must be a valid hostname or IP address.';
  }
  if (port !== null && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    return 'SMTP Port must be an integer between 1 and 65535.';
  }
  if (fromEmail && !EMAIL_RE.test(fromEmail)) {
    return 'Sender Email Address must be a valid email address.';
  }
  if (replyToEmail && !EMAIL_RE.test(replyToEmail)) {
    return 'Reply-To Email Address must be a valid email address.';
  }
  if (timeoutMs !== null && (!Number.isInteger(timeoutMs) || timeoutMs < 1000 || timeoutMs > 120000)) {
    return 'Connection Timeout must be between 1000 and 120000 ms.';
  }
  if (useTls && useSsl) {
    return 'STARTTLS and Direct SSL/TLS cannot both be enabled simultaneously.';
  }
  if (port === SSL_PORT && (!useSsl || useTls)) {
    return 'Port 465 requires Direct SSL/TLS enabled and STARTTLS disabled.';
  }
  if (port === STARTTLS_PORT && (!useTls || useSsl)) {
    return 'Port 587 requires STARTTLS enabled and Direct SSL/TLS disabled.';
  }
  return null;
}

export function getSenderIdentityWarning(username, fromEmail) {
  const user = (username || '').trim();
  const sender = (fromEmail || '').trim();
  const lowerUser = user.toLowerCase();
  if (
    (lowerUser.endsWith('@gmail.com') || lowerUser.endsWith('@googlemail.com')) &&
    sender &&
    sender.toLowerCase() !== lowerUser
  ) {
    return `SMTP Username (${user}) differs from Sender Email Address (${sender}). Gmail/Google Workspace rewrites the From header to ${user} unless ${sender} is verified as a "Send mail as" alias in Gmail, or you authenticate using ${sender}'s own App Password.`;
  }
  return null;
}
