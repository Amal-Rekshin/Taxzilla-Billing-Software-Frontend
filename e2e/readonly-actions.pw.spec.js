// Read-Only Mode audit: on every workspace page, click every control (and one level into any menu or dialog it opens)
// as an account whose plan has expired, and record each write request (POST/PUT/PATCH/DELETE) the app sends.
// A write request means a control that still acts in Read-Only Mode. The backend refuses it (403 SUBSCRIPTION_EXPIRED,
// as it does for real), so the only harm is a control that looks usable; the test lists them.
// Backend is mocked in-browser (no DB, no network). RO_ROUTES=/parties,/items limits the pages.
import { expect, test } from '@playwright/test';

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const P1 = '11111111-1111-4111-8111-111111111111';
const today = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const uid = (p, n) => `${p}-2222-4222-8222-${String(n).padStart(12, '0')}`;

const ROUTES = (process.env.RO_ROUTES || [
  '/home', '/parties', '/party-details', '/items', '/sale-invoices', '/estimate-quotation', '/proforma-invoice', '/payment-in',
  '/sale-order', '/delivery-challan', '/sale-return', '/purchase-bills', '/payment-out', '/purchase-order', '/purchase-return',
  '/expenses', '/bank-accounts', '/cash-in-hand', '/cheques', '/loan-accounts', '/journal-entries', '/chart-of-accounts',
  '/godown-management', '/job-work-out', '/settings', '/reports', '/reports/day-book', '/reports/sale',
  '/import-items', '/import-parties', '/update-items-bulk', '/barcode-generator', '/recycle-bin', '/close-financial-year',
  '/accountant-access', '/gst-model-documents', '/loyalty-points', '/setup-business', '/admin-console',
].join(',')).split(',').map((r) => r.trim()).filter(Boolean);

const MENU_KEYS = ['home', 'reports', 'sale', 'purchase', 'parties', 'items', 'utilities', 'cash-bank', 'accounting', 'settings',
  'expenses', 'sale.sale-invoices', 'utilities.accountant-access', 'reports.report-sale', 'reports.report-party-statement',
  'reports.report-gstr-1', 'reports.report-stock-summary', 'reports.report-bank-statement', 'reports.report-gst-report',
  'reports.report-expense', 'reports.report-sale-orders', 'reports.report-loan-statement'];

const party = (n) => ({ id: uid('31111111', n), name: `Ravi Traders ${n}`, type: 'CUSTOMER', phone: '9876543210', currentBalance: 500, openingBalance: 0 });
const item = (n) => ({ id: uid('41111111', n), name: `Steel Rod ${n}`, type: 'PRODUCT', salePrice: 100, purchasePrice: 80, currentStock: 10, openingStock: 10, taxRate: 18, unit: 'PCS', version: 0 });
const txn = (n, type) => ({
  id: uid('21111111', n), type, prefix: 'INV-', number: `INV-${n}`, date: ISO, dueDate: '2099-12-31', partyId: P1, partyName: 'Ravi Traders 1',
  total: 1000, paidAmount: 0, balance: 1000, status: 'UNPAID', paymentMode: 'CREDIT', createdBy: 'u1', subtotal: 1000, lines: [], version: 0,
  allowedActions: {},
});

test.describe.configure({ mode: 'parallel' });

for (const route of ROUTES) {
  test(`read-only: ${route}`, async ({ page }) => {
    test.setTimeout(600_000);
    const writes = [];
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)));

    await page.addInitScript(({ firm }) => {
      const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
      const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
      sessionStorage.setItem('taxzilla_jwt_token', token);
      sessionStorage.setItem('taxzilla_active_business_id', firm);
      sessionStorage.setItem('taxzilla_active_firm_id', firm);
      sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm], subscriptionStatus: 'EXPIRED', accessMode: 'VIEW_ONLY' }));
      window.print = () => {};
      window.open = () => null;
      window.confirm = () => true;     // confirmation dialogs: proceed, to see whether a write follows
      window.alert = () => {};
      window.prompt = () => 'x';
    }, { firm: FIRM });

    await page.route('**/*', async (route) => {
      const req = route.request();
      const type = req.resourceType();
      if (type !== 'fetch' && type !== 'xhr') return route.fallback();
      const url = new URL(req.url());
      // App files the dev server serves (the PDF engine fetches its embedded fonts) are not backend calls.
      if (/^\/(src|node_modules|@)/.test(url.pathname)) return route.fallback();
      const p = url.pathname.replace(/^\/api(?=\/)/, '');
      const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      const page_ = (rows) => json({ content: rows, totalElements: rows.length, page: 0, size: 500, totalPages: 1, last: true });
      if (req.method() !== 'GET' && !/^\/(auth\/(login|refresh)|api\/public\/)/.test(p)) {
        writes.push(`${req.method()} ${p}`);
        return json({ success: false, code: 'SUBSCRIPTION_EXPIRED', error: 'SUBSCRIPTION_EXPIRED', accessMode: 'VIEW_ONLY', message: 'Your subscription has expired. Renew your plan to perform this action.', status: 403 }, 403);
      }
      if (p === '/auth/me') {
        return json({
          user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM], subscriptionStatus: 'EXPIRED', accessMode: 'VIEW_ONLY', validUntil: '2026-01-01' },
          firms: [{ id: FIRM, name: 'Test Firm' }], activeFirm: { id: FIRM, name: 'Test Firm' }, menuKeys: MENU_KEYS, organization: { id: 'o1', name: 'Org', validUntil: '2026-01-01' },
        });
      }
      if (p.startsWith('/api/subscription-access/status')) return json({ readOnly: true, accessMode: 'READ_ONLY', subscriptionState: 'EXPIRED', status: 'EXPIRED', trialExpired: false, daysRemaining: 0 });
      if (p === '/parties') return page_([party(1), party(2)]);
      if (p === '/items') return page_([item(1), item(2)]);
      // Each list holds its own documents (distinct ids, as real UUIDs are): reports that combine lists must not see one id twice.
      if (/^\/(sales|purchases)\/[a-z-]+$/.test(p)) {
        const tag = (p.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 9000) + 1000;
        return page_([1, 2].map((n) => ({ ...txn(n, 'SALE_INVOICE'), id: uid('21111111', tag * 10 + n) })));
      }
      if (p === '/payments' || p === '/expenses') return page_([]);
      if (p === '/api/bootstrap') return json({ parties: [party(1)], items: [item(1)], transactions: [txn(1, 'SALE_INVOICE')], units: [], categories: [], godowns: [], accounts: [] });
      if (req.method() === 'GET') return json([]);
      return json({});
    });

    // Controls inside the page (not the app sidebar / top bar), visible, in document order.
    const controls = (scope) => page.evaluate((scopeSel) => {
      const root = document.querySelector(scopeSel) || document.body;
      const els = Array.from(root.querySelectorAll('button, [role="button"], [role="menuitem"], [role="switch"], input[type="checkbox"], input[type="submit"]'));
      return els.map((el, i) => {
        const r = el.getBoundingClientRect();
        const visible = r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
        const inShell = Boolean(el.closest('aside, nav, header, [data-testid="top-navbar"]'));
        const label = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.getAttribute('type') || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        return { i, visible, inShell, disabled: el.disabled === true, label };
      }).filter((c) => c.visible && !c.inShell && !c.disabled);
    }, scope);

    const clickNth = async (scope, label, index) => {
      const ok = await page.evaluate(({ scopeSel, idx }) => {
        const root = document.querySelector(scopeSel) || document.body;
        const el = Array.from(root.querySelectorAll('button, [role="button"], [role="menuitem"], [role="switch"], input[type="checkbox"], input[type="submit"]'))[idx];
        if (!el) return false;
        el.scrollIntoView({ block: 'center' });
        el.click();
        return true;
      }, { scopeSel: scope, idx: index });
      return ok;
    };

    const open = async () => {
      await page.goto(route);
      await page.waitForTimeout(1200);
    };

    await open();
    const guarded = await page.locator('[data-testid="read-only-page-guard"]').count();
    const landedOn = new URL(page.url()).pathname;
    const first = (await controls('main')).slice(0, 45);
    console.log(`RO ${route}: landed on ${landedOn}, read-only guard ${guarded ? 'active' : 'ABSENT'}, ${first.length} controls`);
    const found = [];
    for (const c of first) {
      await open();
      const before = new Set((await controls('body')).map((x) => x.i));
      const w0 = writes.length;
      await clickNth('main', c.label, c.i);
      await page.waitForTimeout(500);
      if (writes.length > w0) found.push({ control: c.label, writes: writes.slice(w0) });
      // One level deeper: controls that appeared in a menu or dialog after this click.
      const after = (await controls('body')).filter((x) => !before.has(x.i));
      const popups = await page.evaluate(() => Boolean(document.querySelector('[role="dialog"], [role="menu"], [role="alertdialog"], .fixed.inset-0')));
      if (!popups || after.length === 0) continue;
      for (const d of after.slice(0, 10)) {
        await open();
        await clickNth('main', c.label, c.i);
        await page.waitForTimeout(400);
        const w1 = writes.length;
        await clickNth('body', d.label, d.i);
        await page.waitForTimeout(600);
        if (writes.length > w1) found.push({ control: `${c.label} › ${d.label}`, writes: writes.slice(w1) });
      }
    }
    test.info().annotations.push({ type: 'read-only leaks', description: JSON.stringify(found) });
    console.log(`RO ${route}: ${found.length} control(s) sent writes${found.length ? `\n  ${found.map((f) => `${f.control} -> ${[...new Set(f.writes)].join(', ')}`).join('\n  ')}` : ''}`);
    expect(errors.filter((e) => !/ResizeObserver/.test(e))).toEqual([]);
    expect(found).toEqual([]);
  });
}
