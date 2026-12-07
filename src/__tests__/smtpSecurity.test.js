import { describe, expect, it } from 'vitest';
import { withDirectSsl, withSmtpPort, withStartTls } from '../utils/smtpSecurity';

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
});
