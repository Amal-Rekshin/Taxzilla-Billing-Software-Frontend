// Helpers for sharing a sale invoice (message text, phone/e-mail normalisation, channel URLs).
// The message follows Settings ▸ Transaction Message (header/footer for "Sales Transaction") and the
// firm's currency symbol and decimal places (Settings ▸ General).

import { fillTemplate } from './messaging';
import { formatMoney } from './money';
import settingsStorage, { getActiveAccountName } from './settingsStorage';

const SALES_TEMPLATE = 'Sales Transaction';

/** Digits only; a bare 10-digit Indian mobile gets the 91 country code. Returns '' when unusable. */
export function normalizeWhatsappPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : '';
}

export const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());

/** Header and footer configured for sales messages, with {firm_name} / {party_name} filled in. */
export function salesMessageFrame(settings, vars) {
  const tpl = settings?.txnMsgTemplates?.[SALES_TEMPLATE] || {};
  const header = tpl.header ?? settings?.txnMsgHeader ?? '';
  const footer = tpl.footer ?? settings?.txnMsgFooter ?? '';
  // A line whose placeholder cannot be filled (e.g. the firm name is unknown) is left out, never sent half-filled.
  const fill = (t) => {
    const out = fillTemplate(t, vars).trim();
    return /\{[a-z_]+\}/i.test(out) ? '' : out;
  };
  return { header: fill(header), footer: fill(footer) };
}

/**
 * pdf: 'attached' (share sheet), 'download' (PDF saved locally, user must attach) or 'none'.
 * `settings` defaults to the active firm's settings; `firmName` to the active firm's name.
 */
export function buildShareMessage(row, { pdf = 'none', settings = settingsStorage.getSettings(), firmName = getActiveAccountName() } = {}) {
  const name = row?.party || row?.customerName || 'Customer';
  const no = row?.docNo || row?.invoiceNo || '';
  const balance = Number(row?.balance || 0);
  const money = (v) => formatMoney(v, { settings, space: true });
  // getActiveAccountName() falls back to the product name; that must never appear as the firm in a message.
  const firm = firmName && firmName !== 'Taxzilla Accounts' ? firmName : undefined;
  const { header, footer } = salesMessageFrame(settings, { firm_name: firm, party_name: name });
  const lines = [
    ...(header ? [header] : []),
    `Hello ${name},`,
    `Invoice ${no} dated ${row?.date || ''} for ${money(row?.total)}.`,
    balance > 0 ? `Balance due: ${money(balance)}.` : 'Paid in full. Thank you!',
  ];
  if (pdf === 'attached') lines.push('The invoice PDF is attached.');
  if (pdf === 'download') lines.push('The invoice PDF was downloaded to your device — please attach it to this message.');
  if (footer) lines.push(footer);
  return lines.join('\n');
}

/** URL for a channel, with the party's phone / e-mail prefilled when known. */
export function buildChannelUrl(channel, { phone = '', email = '', text = '', subject = '' } = {}) {
  const t = encodeURIComponent(text);
  if (channel === 'whatsapp') {
    const p = normalizeWhatsappPhone(phone);
    return p ? `https://wa.me/${p}?text=${t}` : `https://wa.me/?text=${t}`;
  }
  if (channel === 'email') {
    return `mailto:${isValidEmail(email) ? email.trim() : ''}?subject=${encodeURIComponent(subject)}&body=${t}`;
  }
  if (channel === 'sms') {
    const p = String(phone || '').replace(/[^\d+]/g, '');
    return `sms:${p}?body=${t}`;
  }
  return '';
}
