// Route error sweep: every route of the app, for every kind of account, against a real (local) backend.
// Records console errors and warnings, uncaught errors and unhandled rejections, 5xx responses and pages that fell into
// the error boundary. Also: a Developer "View as" session, an account whose plan has expired, and the backend going away
// mid-page (every API call refused) and coming back.
//
// Needs a local backend with the sweep accounts; never point it at a shared or production backend:
//   E2E_BACKEND_URL=http://127.0.0.1:18083
//   E2E_SWEEP_PASSWORD=...                       (one password for all sweep accounts)
//   E2E_SWEEP_ACCOUNTS=DEVELOPER=dev@x,OWNER=o@x,SUPER_ADMIN=sa@x,ADMIN=a@x,USER=u@x,EXPIRED=e@x
//   E2E_SWEEP_FIRM=<firm id for ADMIN / USER / view-as>   E2E_VIEW_AS_ADMIN_ID=<admin id to view as>   (optional)
//   E2E_DEV_TOTP_SECRET=<base32>                 (once the developer account has enrolled its authenticator)
// Without E2E_BACKEND_URL the sweep is skipped. Results: test-results/route-sweep-<session>.json
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const BACKEND = process.env.E2E_BACKEND_URL;
const PASSWORD = process.env.E2E_SWEEP_PASSWORD || '';
const ACCOUNTS = Object.fromEntries((process.env.E2E_SWEEP_ACCOUNTS || '').split(',').filter(Boolean)
  .map((kv) => kv.split('=').map((s) => s.trim())));
const FIRM = process.env.E2E_SWEEP_FIRM || '';
const VIEW_AS_ADMIN = process.env.E2E_VIEW_AS_ADMIN_ID || '';
const ONLY = (process.env.SWEEP_ROUTES || '').split(',').map((s) => s.trim()).filter(Boolean);

// Routes that end the session are visited by nobody; parameter routes other than reports need ids the sweep does not have.
const SKIP = new Set(['/logout', '/signout', '/developer/login', '/templates/:id/designer', '/developer/health/:serviceId', '/super-admin/admins/:orgId']);

/** Every path declared in App.jsx's signed-in <Routes>, nested layout routes joined to their parent. */
function appRoutes() {
  const src = fs.readFileSync(path.resolve('src/App.jsx'), 'utf8');
  const start = src.indexOf('{/* Redirects & Error Pages */}');
  const body = src.slice(start);
  const stack = [];
  const out = new Set();
  for (let i = 0; i < body.length;) {
    if (body.startsWith('</Routes>', i) && stack.length === 0) break;
    if (body.startsWith('</Route>', i)) { stack.pop(); i += 8; continue; }
    if (body.startsWith('<Route', i) && /[\s>]/.test(body[i + 6])) {
      let j = i + 6;
      for (let depth = 0; j < body.length; j++) {
        const c = body[j];
        if (c === '{') depth++;
        else if (c === '}') depth--;
        else if (c === '>' && depth === 0) break;
      }
      const tag = body.slice(i, j + 1);
      const own = /path="([^"]*)"/.exec(tag)?.[1] ?? '';
      const parent = stack.at(-1) ?? '';
      const full = own.startsWith('/') ? own : `${parent}/${own}`.replace(/\/+$/, '');
      if (!/<Route\s+index\b/.test(tag)) out.add(full === '/*' ? '/no-such-page' : (full || '/'));
      if (body[j - 1] !== '/') stack.push(full);
      i = j + 1;
      continue;
    }
    i++;
  }
  return [...out].filter((r) => !SKIP.has(r) && !r.includes('*'));
}

function totp(secretBase32, at = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of secretBase32.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(ch).toString(2).padStart(5, '0');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** Collects everything that went wrong on the page, per route. */
function watch(page) {
  const state = { route: '(login)', last: Date.now(), problems: [], clientErrors: 0 };
  const add = (kind, text) => state.problems.push({ route: state.route, kind, text: String(text).slice(0, 400) });
  page.on('console', (m) => {
    const t = m.type();
    if (t !== 'error' && t !== 'warning') return;
    const text = m.text();
    // The browser's own line for a non-2xx response; responses are judged by status below (4xx is a permission
    // answer the page shows, 5xx is a problem).
    if (/^Failed to load resource: the server responded with a status of 4\d\d/.test(text)) { state.clientErrors++; return; }
    if (state.offline && /^Failed to load resource: net::ERR_/.test(text)) return;
    add(`console.${t}`, text);
  });
  page.on('pageerror', (e) => add('uncaught', `${e.name}: ${e.message}`));
  state.open = new Map();
  state.calls = new Map();
  page.on('request', (r) => {
    if (!['fetch', 'xhr'].includes(r.resourceType())) return;
    state.open.set(r, Date.now());
    state.last = Date.now();
    // Same method and full URL: a paged load (new cursor each time) is not a loop.
    const u = new URL(r.url());
    const key = `${r.method()} ${u.pathname}${u.search}`;
    state.calls.set(key, (state.calls.get(key) || 0) + 1);
  });
  const done = (r) => { if (state.open.delete(r)) state.last = Date.now(); };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  page.on('response', (r) => {
    if (r.status() >= 500 && !state.offline) add('http5xx', `${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
    if (r.status() >= 400 && r.status() < 500) (state.denied ||= []).push(`${state.route} ${r.status()} ${r.request().method()} ${new URL(r.url()).pathname}`);
  });
  return state;
}

async function settle(page, state, max = 8_000) {
  const t0 = Date.now();
  await page.waitForTimeout(250);
  while (Date.now() - t0 < max) {
    // Quiet: nothing started or finished for 500 ms, and nothing open but long-lived streams (open over 4 s).
    const now = Date.now();
    const busy = [...state.open.values()].some((t) => now - t < 4_000);
    if (!busy && now - state.last > 500) break;
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(150);
}

async function go(page, state, route) {
  state.route = route;
  state.calls.clear();
  const t0 = Date.now();
  await page.evaluate((r) => {
    window.history.pushState({}, '', r);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, route);
  await settle(page, state);
  const crashed = await page.getByText(/Unable to load page|Something went wrong while loading this page/).first().isVisible().catch(() => false);
  if (crashed) state.problems.push({ route, kind: 'error-boundary', text: 'page fell into the error boundary' });
  (state.timings ||= []).push([route, Date.now() - t0]);
  // One page view should not call the same endpoint over and over (a render or event loop).
  for (const [key, n] of state.calls) if (n > 15) state.problems.push({ route, kind: 'request-loop', text: `${n} x ${key}` });
}

async function login(page, state, role) {
  const email = ACCOUNTS[role];
  if (role === 'DEVELOPER') {
    let enrollmentSecret = null;
    page.on('response', async (r) => {
      if (r.url().includes('/api/dev/auth/login')) enrollmentSecret = (await r.json().catch(() => ({})))?.secret || enrollmentSecret;
    });
    await page.goto('/developer/login');
    await page.locator('#dev-email').fill(email);
    await page.locator('#dev-password').fill(PASSWORD);
    // The field is required; before enrollment the backend ignores the code and answers with the enrollment secret.
    await page.locator('#dev-totp').fill(process.env.E2E_DEV_TOTP_SECRET ? totp(process.env.E2E_DEV_TOTP_SECRET) : '000000');
    await page.getByRole('button', { name: /Sign In to Developer Portal/i }).click();
    const confirm = page.locator('#confirm-totp');
    await Promise.race([confirm.waitFor({ timeout: 15_000 }).catch(() => {}), page.waitForURL(/\/developer(?!\/login)/, { timeout: 15_000 }).catch(() => {})]);
    if (await confirm.isVisible().catch(() => false)) {
      expect(enrollmentSecret, 'developer enrollment secret').toBeTruthy();
      // Printed for the next run: the account is enrolled from here on.
      console.log(`[route-sweep] developer enrolled; E2E_DEV_TOTP_SECRET=${enrollmentSecret}`);
      fs.mkdirSync('test-results', { recursive: true });
      fs.writeFileSync('test-results/route-sweep-dev-totp.txt', enrollmentSecret);
      await confirm.fill(totp(enrollmentSecret));
      await page.locator('form:has(#confirm-totp) button[type="submit"]').click();
    }
  } else {
    await page.goto('/login');
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(PASSWORD);
    await page.locator('#btn-login').click();
  }
  await page.waitForURL((u) => !/\/(developer\/)?login/.test(u.pathname), { timeout: 30_000 });
  if (FIRM && ['ADMIN', 'USER'].includes(role)) {
    await page.evaluate((firm) => {
      sessionStorage.setItem('taxzilla_active_firm_id', firm);
      sessionStorage.setItem('taxzilla_active_business_id', firm);
      localStorage.setItem('taxzilla_active_firm_id', firm);
    }, FIRM);
    await page.reload();
  }
  await settle(page, state, 30_000);
  state.problems = state.problems.filter((p) => p.kind !== 'console.warning' || !/Download the React DevTools/.test(p.text));
}

async function routesFor(page) {
  const reports = await page.evaluate(async () => {
    const m = await import('/src/features/reports/reportCatalog.js');
    return m.ALL_REPORTS.map((r) => m.reportPath(r.id));
  });
  const all = [...appRoutes().filter((r) => r !== '/reports/:reportId'), ...reports];
  return ONLY.length ? all.filter((r) => ONLY.includes(r)) : all;
}

function finish(state, session) {
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync(`test-results/route-sweep-${session}.json`, JSON.stringify({ session, clientErrors: state.clientErrors, problems: state.problems, timings: state.timings, denied: state.denied }, null, 1));
  const summary = state.problems.map((p) => `${p.route} [${p.kind}] ${p.text}`).join('\n');
  expect(state.problems, `problems in ${session}:\n${summary}`).toEqual([]);
}

const SESSIONS = ['DEVELOPER', 'OWNER', 'SUPER_ADMIN', 'ADMIN', 'USER', 'EXPIRED', 'VIEW_AS', 'BACKEND_DOWN'];

test.describe.configure({ mode: 'parallel' });
test.describe('route error sweep', () => {
  test.skip(!BACKEND, 'set E2E_BACKEND_URL (a local backend) to run the route sweep');

  for (const session of SESSIONS) {
    test(session, async ({ page }) => {
      test.setTimeout(45 * 60_000);
      const role = session === 'VIEW_AS' ? 'DEVELOPER' : session === 'BACKEND_DOWN' ? 'ADMIN' : session;
      test.skip(!ACCOUNTS[role], `no ${role} account in E2E_SWEEP_ACCOUNTS`);
      await page.addInitScript(() => {
        window.print = () => {};
        window.open = () => null;
      });
      const state = watch(page);
      await login(page, state, role);
      const routes = await routesFor(page);

      if (session === 'VIEW_AS') {
        test.skip(!VIEW_AS_ADMIN, 'set E2E_VIEW_AS_ADMIN_ID');
        await page.evaluate(async (adminId) => {
          const { api } = await import('/src/services/api.js');
          const res = await api.dev.viewAs.start({ adminId, reason: 'UAT route sweep (automated)', ticketRef: 'UAT-SWEEP' });
          sessionStorage.setItem('taxzilla_dev_view_as_token', res.viewAsToken);
          sessionStorage.setItem('taxzilla_dev_view_as_session', JSON.stringify(res));
          window.dispatchEvent(new Event('taxzilla-view-as-changed'));
        }, VIEW_AS_ADMIN);
        await settle(page, state);
        for (const r of routes.filter((x) => !/^\/(developer|owner|super-admin)\b/.test(x))) await go(page, state, r);
        await page.evaluate(async () => {
          const { api } = await import('/src/services/api.js');
          await api.dev.viewAs.stop?.().catch?.(() => {});
          sessionStorage.removeItem('taxzilla_dev_view_as_token');
          sessionStorage.removeItem('taxzilla_dev_view_as_session');
        });
        return finish(state, session);
      }

      if (session === 'BACKEND_DOWN') {
        const pages = ['/home', '/sale-invoices', '/create-sale', '/parties', '/items', '/payment-in', '/reports/profit-and-loss', '/journal-entries'];
        await go(page, state, pages[0]);
        state.offline = true;
        const refuse = (route) => (['fetch', 'xhr'].includes(route.request().resourceType()) ? route.abort('connectionrefused') : route.fallback());
        await page.route('**/*', refuse);
        for (const r of pages) await go(page, state, r);
        await page.unroute('**/*', refuse);
        state.offline = false;
        // Backend is back: pages load again without a reload.
        for (const r of pages) await go(page, state, r);
        return finish(state, session);
      }

      for (const r of routes) await go(page, state, r);
      finish(state, session);
    });
  }
});
