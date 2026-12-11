import { describe, expect, it } from 'vitest';
import {
  EMPTY_SMTP_FORM,
  getSenderIdentityWarning,
  mapSmtpConfigResponse,
  validateSmtpForm,
  withDirectSsl,
  withSmtpPort,
  withStartTls,
} from '../utils/smtpSecurity';

const form = { host: 'smtp.example.com', port: 587, useTls: true, useSsl: false };

describe('smtpSecurity', () => {
  it('picks the security option from the port', () => {
    expect(withSmtpPort({ ...form, useSsl: true }, '587')).toMatchObject({ useTls: true, useSsl: false });
    expect(withSmtpPort(form, '465')).toMatchObject({ port: '465', useTls: false, useSsl: true });
    expect(withSmtpPort(form, '2525')).toMatchObject({ port: '2525', useTls: true, useSsl: false });
  });

  it('moves the port when the security option changes, and never keeps both on', () => {
    expect(withDirectSsl(form, true)).toMatchObject({ port: 465, useTls: false, useSsl: true });
    expect(withStartTls({ ...form, port: 465, useTls: false, useSsl: true }, true)).toMatchObject({ port: 587, useTls: true, useSsl: false });
    expect(withDirectSsl({ ...form, port: 2525 }, true)).toMatchObject({ port: 2525, useTls: false, useSsl: true });
  });

  it('does not allow the required option to be turned off on 587 and 465', () => {
    expect(withStartTls(form, false)).toMatchObject({ useTls: true, useSsl: false });
    expect(withDirectSsl({ ...form, port: 465, useTls: false, useSsl: true }, false)).toMatchObject({ useTls: false, useSsl: true });
  });

  it('keeps the other fields', () => {
    expect(withSmtpPort(form, '465').host).toBe('smtp.example.com');
  });

  it('keeps unconfigured SMTP form completely blank with no prefilled business values', () => {
    expect(EMPTY_SMTP_FORM).toMatchObject({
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
    });
    expect(mapSmtpConfigResponse({ configured: false, host: '', port: null, active: false })).toEqual(EMPTY_SMTP_FORM);
    expect(mapSmtpConfigResponse({
      configured: true,
      id: 'cfg-1',
      host: 'smtp.custom.test',
      port: 587,
      username: 'mailer@custom.test',
      fromName: 'Custom Org',
      fromEmail: 'sender@custom.test',
      replyToEmail: 'reply@custom.test',
      useTls: true,
      useSsl: false,
      timeoutMs: 10000,
      active: true,
      hasPassword: true,
    })).toMatchObject({
      host: 'smtp.custom.test',
      port: 587,
      replyToEmail: 'reply@custom.test',
      active: true,
      hasPassword: true,
    });
  });

  it('validates mandatory fields, emails, ports, timeouts, and TLS/SSL compatibility', () => {
    const valid = {
      host: 'smtp.custom.test',
      port: 587,
      username: 'mailer@custom.test',
      password: 'secret',
      fromName: 'Custom Org',
      fromEmail: 'sender@custom.test',
      replyToEmail: 'reply@custom.test',
      useTls: true,
      useSsl: false,
      timeoutMs: 10000,
      active: true,
    };
    expect(validateSmtpForm(valid)).toBeNull();
    expect(validateSmtpForm({ ...valid, host: '' })).toMatch(/Host/i);
    expect(validateSmtpForm({ ...valid, port: 70000 })).toMatch(/Port/i);
    expect(validateSmtpForm({ ...valid, fromEmail: 'bad' })).toMatch(/Sender Email/i);
    expect(validateSmtpForm({ ...valid, replyToEmail: 'bad' })).toMatch(/Reply-To/i);
    expect(validateSmtpForm({ ...valid, timeoutMs: 200 })).toMatch(/Timeout/i);
    expect(validateSmtpForm({ ...valid, useSsl: true })).toMatch(/both/i);
    expect(validateSmtpForm({ ...valid, port: 465, useTls: true, useSsl: false })).toMatch(/465/);
  });

  it('warns when a Gmail SMTP username differs from Sender Email Address', () => {
    expect(getSenderIdentityWarning('user@gmail.com', 'other@gmail.com')).toMatch(/Send mail as/i);
    expect(getSenderIdentityWarning('user@gmail.com', 'user@gmail.com')).toBeNull();
    expect(getSenderIdentityWarning('apikey', 'sender@custom-domain.com')).toBeNull();
  });
});
