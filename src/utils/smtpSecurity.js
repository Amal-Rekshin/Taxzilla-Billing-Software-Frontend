// Port 587 speaks STARTTLS and port 465 speaks direct SSL; mixing them fails before login.
export const STARTTLS_PORT = 587;
export const SSL_PORT = 465;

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
