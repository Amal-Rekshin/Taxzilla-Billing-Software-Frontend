/**
 * Portal branding: the logo of the signed-in account's Super Admin hierarchy.
 *
 * The backend resolves it from the authenticated account (Super Admin -> their Admins -> their Users); the frontend
 * never sends an account or Super Admin id. The logo bytes are served only to signed-in callers
 * (`/api/me/branding/logo`), so they are loaded with the session's token and shown through an object URL, kept in
 * memory per account (never in shared browser storage, so the next account on this device cannot see it).
 *
 * The login page is not branded per hierarchy: it always shows the bundled Taxzilla logo.
 */
import { apiRequest } from '../../services/api';
import api from '../../services/api';

export const PORTAL_BRANDING_CHANGED_EVENT = 'taxzilla_portal_branding_changed';

// Device-wide keys of the retired login-page branding (`?brand=` codes). Removed so no hierarchy's logo or code
// lingers on a shared device.
const RETIRED_KEYS = ['taxzilla_login_brand', 'taxzilla_login_branding'];
try {
  RETIRED_KEYS.forEach((k) => localStorage.removeItem(k));
} catch {
  /* storage unavailable */
}

/** account id -> { url, objectUrl } (one logo per signed-in account; replaced when the logo changes). */
const objectUrls = new Map();

function revoke(objectUrl) {
  try {
    URL.revokeObjectURL(objectUrl);
  } catch {
    /* ignore */
  }
}

/** Releases every cached logo except the given account's (on sign-out or account switch). */
export function releasePortalLogos(keepAccountId = null) {
  for (const [accountId, entry] of objectUrls) {
    if (accountId !== keepAccountId) {
      revoke(entry.objectUrl);
      objectUrls.delete(accountId);
    }
  }
}

/** Object URL of the account's logo at `url` (loaded once per account and logo version). */
async function logoObjectUrl(accountId, url) {
  const cached = objectUrls.get(accountId);
  if (cached && cached.url === url) return cached.objectUrl;
  const blob = await apiRequest(url, { responseType: 'blob' });
  if (!(blob instanceof Blob) || blob.size === 0) throw new Error('Empty logo');
  const objectUrl = URL.createObjectURL(blob);
  const previous = objectUrls.get(accountId);
  objectUrls.set(accountId, { url, objectUrl });
  if (previous) revoke(previous.objectUrl);
  return objectUrl;
}

/**
 * The signed-in account's portal branding.
 * @returns {Promise<{logoSrc: string|null, source: 'SUPER_ADMIN'|'OWNER_DEFAULT'|'NONE', isCustomLogo: boolean}>}
 *   `logoSrc` null means "show the default Taxzilla logo".
 */
export async function loadPortalBranding(accountId) {
  const mine = await api.branding.getMine();
  const url = typeof mine?.logoUrl === 'string' && mine.logoUrl.startsWith('/api/me/branding/logo') ? mine.logoUrl : null;
  if (!url) {
    releasePortalLogos(null);
    return { logoSrc: null, source: mine?.source || 'NONE', isCustomLogo: false };
  }
  const logoSrc = await logoObjectUrl(accountId, url);
  return { logoSrc, source: mine?.source || 'NONE', isCustomLogo: Boolean(mine?.isCustomLogo) };
}

/** Tells the portal of this tab to reload its branding (after a Super Admin saves or resets their logo). */
export function notifyPortalBrandingChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PORTAL_BRANDING_CHANGED_EVENT));
  }
}
