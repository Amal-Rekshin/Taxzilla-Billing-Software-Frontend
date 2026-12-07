/**
 * messaging.js
 * Shared helpers for customer messages driven by firm settings:
 *  - Settings ▸ Transaction Message (invoice / payment / estimate messages)
 *  - Settings ▸ Party (payment reminders)
 *  - Settings ▸ Service Reminders
 *
 * Messages are delivered through the user's own WhatsApp / SMS / e-mail app via standard
 * deep links (wa.me, sms:, mailto:). No third-party gateway credentials are required.
 */

/** Replaces {placeholders} in a template. Unknown placeholders are left as-is. */
export function fillTemplate(template, vars = {}) {
  return String(template || '').replace(/\{([a-z_]+)\}/gi, (m, key) =>
    vars[key] !== undefined && vars[key] !== null ? String(vars[key]) : m
  );
}

/** Digits-only phone for wa.me; assumes India (+91) for 10-digit numbers. */
export function normalizePhoneForWhatsApp(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  return digits;
}

/**
 * Builds a deep link for the given channel.
 * @param {'whatsapp'|'sms'|'email'|'taxzilla'} channel
 */
export function buildShareUrl(channel, { phone = '', email = '', subject = '', message = '' } = {}) {
  const text = encodeURIComponent(message);
  switch (channel) {
    case 'sms': {
      const to = String(phone || '').replace(/[^\d+]/g, '');
      return `sms:${to}?body=${text}`;
    }
    case 'email':
      return `mailto:${encodeURIComponent(email || '')}?subject=${encodeURIComponent(subject || '')}&body=${text}`;
    case 'whatsapp':
    case 'taxzilla':
    default: {
      const to = normalizePhoneForWhatsApp(phone);
      return to ? `https://wa.me/${to}?text=${text}` : `https://wa.me/?text=${text}`;
    }
  }
}

/** Opens the share link in a new tab/app. Returns false when the browser blocked it. */
export function openShareUrl(url) {
  if (typeof window === 'undefined') return false;
  const w = window.open(url, '_blank', 'noopener,noreferrer');
  return !!w || url.startsWith('mailto:') || url.startsWith('sms:');
}

/** Parses 'YYYY-MM-DD', 'DD/MM/YYYY' or a Date into a Date at local midnight. */
export function parseDateLoose(value) {
  if (!value) return null;
  if (value instanceof Date) return new Date(value.getFullYear(), value.getMonth(), value.getDate());
  const s = String(value).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function formatDDMMYYYY(date) {
  if (!date) return '';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${date.getFullYear()}`;
}

/**
 * Service reminders derived from sale invoices: every item sold is due for service
 * `intervalDays` after the invoice date. Shows reminders due within `advanceDays`
 * and overdue ones from the last 30 days.
 */
export function computeServiceReminders(invoices = [], { intervalDays = 90, advanceDays = 7 } = {}, dispatched = {}, today = new Date()) {
  const base = parseDateLoose(today);
  const windowEnd = new Date(base);
  windowEnd.setDate(windowEnd.getDate() + Math.max(0, Number(advanceDays) || 0));
  const overdueFloor = new Date(base);
  overdueFloor.setDate(overdueFloor.getDate() - 30);
  const interval = Math.max(1, Number(intervalDays) || 90);

  const out = [];
  (Array.isArray(invoices) ? invoices : []).forEach((inv) => {
    if (!inv || String(inv.status || '').toUpperCase().includes('CANCEL')) return;
    const invDate = parseDateLoose(inv.rawDate || inv.invoiceDate || inv.date);
    if (!invDate) return;
    const due = new Date(invDate);
    due.setDate(due.getDate() + interval);
    if (due > windowEnd || due < overdueFloor) return;

    const items = Array.isArray(inv.items) && inv.items.length ? inv.items : Array.isArray(inv.rows) ? inv.rows : [];
    items.forEach((it, idx) => {
      const itemName = it?.item || it?.name || it?.itemName || it?.description;
      if (!itemName) return;
      const key = `${inv.id || inv.docNo}:${idx}:${itemName}`;
      out.push({
        id: key,
        key,
        party: inv.partyName || inv.party || 'Customer',
        contact: inv.phoneNo || inv.phone || '',
        email: inv.email || '',
        item: String(itemName),
        invoiceNo: inv.docNo || inv.invoiceNo || '',
        dueDate: formatDDMMYYYY(due),
        dueAt: due.getTime(),
        status: dispatched[key] ? 'DISPATCHED' : due < base ? 'PENDING' : 'SCHEDULED',
        dispatchedAt: dispatched[key] || null,
      });
    });
  });
  return out.sort((a, b) => a.dueAt - b.dueAt);
}
