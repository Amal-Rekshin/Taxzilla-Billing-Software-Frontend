// E2E for the Reports workspace: layout per screen size, Sale Invoices filters reaching the server, and every report
// page rendering without errors or page-level horizontal overflow. Backend is mocked in-browser (no DB, no network).
// Optional: REPORTS_SHOT_DIR=/some/dir saves screenshots of the main screens.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const catalogSrc = fs.readFileSync(path.join(here, '../src/features/reports/reportCatalog.js'), 'utf8');
const REPORT_IDS = Array.from(catalogSrc.matchAll(/\bid: '([a-z0-9-]+)'/g), (m) => m[1]);
// Each report category is gated by its own menu key (reportCatalog.js); this account holds all of them.
const CATEGORY_MENU_KEYS = Array.from(catalogSrc.matchAll(/menuKey: '([a-z0-9.-]+)'/g), (m) => m[1]);

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '33333333-3333-4333-8333-333333333333';
const today = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const id = (n) => `2222222${n}-2222-4222-8222-222222222222`;
const inv = (n, extra = {}) => ({
  id: id(n), type: 'SALE_INVOICE', prefix: 'INV-', number: `INV-000${n}`, date: ISO, dueDate: '2099-12-31', partyId: P1,
  partyName: 'Ravi Traders', total: 1000, paidAmount: 0, balance: 1000, status: 'UNPAID', paymentMode: 'CREDIT',
  createdBy: 'u1', subtotal: 1000, lines: [], ...extra,
});

const SHOTS = process.env.REPORTS_SHOT_DIR;
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false });
};

test.beforeEach(async ({ page }) => {
  const server = {
    invoices: [
      inv(1),
      inv(2, { paidAmount: 1000, balance: 0, status: 'PAID', paymentMode: 'CASH' }),
      inv(3, { paidAmount: 400, balance: 600, status: 'PARTIAL', paymentMode: 'UPI', partyId: P2, partyName: 'Meera Stores' }),
      inv(4, { total: 5000, balance: 5000, status: 'CANCELLED' }),
    ],
    invoiceQueries: [],
    errors: [],
  };
  page.server = server;
  page.on('pageerror', (e) => server.errors.push(e.message.slice(0, 300)));

  await page.addInitScript(({ firm }) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
    sessionStorage.setItem('taxzilla_jwt_token', token);
    sessionStorage.setItem('taxzilla_active_business_id', firm);
    sessionStorage.setItem('taxzilla_active_firm_id', firm);
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm] }));
  }, { firm: FIRM });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const type = req.resourceType();
    if (type !== 'fetch' && type !== 'xhr') return route.fallback();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api(?=\/)/, '');
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

    if (p === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM] },
        firms: [{ id: FIRM, name: 'Test Firm' }], activeFirm: { id: FIRM, name: 'Test Firm' },
        menuKeys: ['home', 'reports', 'sale', 'sale.sale-invoices', 'parties', 'items', 'purchase', ...CATEGORY_MENU_KEYS], organization: { id: 'o1', name: 'Org' },
      });
    }
    if (req.method() === 'GET' && p === '/sales/invoices') {
      const q = Object.fromEntries(url.searchParams.entries());
      server.invoiceQueries.push(q);
      const rows = server.invoices.filter((i) => (!q.partyId || i.partyId === q.partyId) && (!q.fromDate || i.date >= q.fromDate) && (!q.toDate || i.date <= q.toDate));
      return json({ content: rows, totalElements: rows.length, page: 0, size: 500, totalPages: 1, last: true });
    }
    if (req.method() === 'GET' && p === '/parties') {
      return json({ content: [{ id: P1, name: 'Ravi Traders', type: 'CUSTOMER' }, { id: P2, name: 'Meera Stores', type: 'CUSTOMER' }], last: true });
    }
    if (req.method() === 'GET') return json([]);
    return json({});
  });
});

/** Page-level horizontal overflow (an inner scroll box is fine; the page itself must not scroll sideways). */
const pageOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.describe('desktop (1440px)', () => {
  test('report navigation sidebar, home cards and the Sale Invoices page', async ({ page }) => {
    await page.goto('/reports');
    const nav = page.getByRole('navigation', { name: 'Reports' });
    await expect(nav).toBeVisible({ timeout: 90_000 });
    const box = await nav.boundingBox();
    expect(Math.round(box.width)).toBeGreaterThanOrEqual(240);
    expect(Math.round(box.width)).toBeLessThanOrEqual(260);
    await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
    await shot(page, 'desktop-home');

    await nav.getByRole('link', { name: 'Sale Invoices' }).click();
    await expect(page).toHaveURL(/\/reports\/sale$/);
    await expect(page.getByRole('heading', { name: 'Sale Invoices', level: 1 })).toBeVisible();
    await expect(page.getByRole('table')).toContainText('INV-0003');
    // Cancelled INV-0004 (5000) is listed but excluded: 1000 + 1000 + 1000 = 3000.
    await expect(page.getByText('₹3,000.00').first()).toBeVisible();
    await expect(page.getByText('1 cancelled excluded')).toBeVisible();
    // The report's own query (the app's background cache load also lists invoices, without filters).
    const reportQuery = page.server.invoiceQueries.find((q) => q.sort === 'date,desc');
    expect(reportQuery.fromDate).toMatch(/^\d{4}-\d{2}-01$/);
    expect(reportQuery.toDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    await shot(page, 'desktop-sale');

    // Party filter goes to the server on Generate.
    await page.getByLabel('Party', { exact: true }).selectOption(P2);
    await page.getByRole('button', { name: 'Generate report' }).click();
    await expect.poll(() => page.server.invoiceQueries.at(-1)?.partyId).toBe(P2);
    await expect(page.getByRole('table')).not.toContainText('INV-0001');
    await expect(page.getByRole('table')).toContainText('INV-0003');

    // Clear restores the default period without a party.
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect.poll(() => page.server.invoiceQueries.at(-1)?.partyId).toBeUndefined();

    // Sorting by amount puts the cancelled 5000 invoice first when descending.
    const amountHeader = page.getByRole('columnheader', { name: /Amount/ });
    await amountHeader.getByRole('button').click();
    await amountHeader.getByRole('button').click();
    await expect(page.locator('tbody tr').first()).toContainText('INV-0004');
    expect(page.server.errors).toEqual([]);
  });

  test('old /report-<id> URLs land on the report page', async ({ page }) => {
    await page.goto('/report-gstr-3b');
    await expect(page).toHaveURL(/\/reports\/gstr-3b$/, { timeout: 90_000 });
    await expect(page.getByRole('heading', { name: 'GSTR-3B · Monthly Summary', level: 1 })).toBeVisible();
  });
});

test.describe('phone (390px)', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('no report sidebar, accordion categories, full-width report with back navigation', async ({ page }) => {
    await page.goto('/reports');
    await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible({ timeout: 90_000 });
    await expect(page.getByRole('navigation', { name: 'Reports' })).toBeHidden();
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'phone-home');

    const gst = page.getByRole('button', { name: /GST Reports/ });
    await expect(gst).toHaveAttribute('aria-expanded', 'false');
    await gst.click();
    await expect(gst).toHaveAttribute('aria-expanded', 'true');
    await shot(page, 'phone-home-gst-open');

    await page.getByRole('button', { name: /Transaction Reports/ }).click();
    await page.getByRole('link', { name: /Sale Invoices/ }).click();
    await expect(page.getByRole('heading', { name: 'Sale Invoices', level: 1 })).toBeVisible();
    // Filters are collapsed behind a toggle; results are cards (no table) on a phone.
    const toggle = page.getByRole('button', { name: /^Filters/ });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('table')).toBeHidden();
    await expect(page.getByRole('list').getByText('INV-0003')).toBeVisible();
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'phone-sale');

    await toggle.click();
    await expect(page.getByLabel('Party', { exact: true })).toBeVisible();
    const generate = page.getByRole('button', { name: 'Generate report' });
    const gbox = await generate.boundingBox();
    expect(gbox.height).toBeGreaterThanOrEqual(44);
    await shot(page, 'phone-sale-filters');

    await page.getByRole('button', { name: 'Back to Reports' }).click();
    await expect(page).toHaveURL(/\/reports$/);
    expect(page.server.errors).toEqual([]);
  });
});

test.describe('tablet (820px)', () => {
  test.use({ viewport: { width: 820, height: 1180 } });

  test('report opens without page overflow', async ({ page }) => {
    await page.goto('/reports/sale');
    await expect(page.getByRole('heading', { name: 'Sale Invoices', level: 1 })).toBeVisible({ timeout: 90_000 });
    expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    await shot(page, 'tablet-sale');
  });
});

test.describe('every report page', () => {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`renders each report at ${viewport.width}px with no errors and no page overflow`, async ({ page }) => {
      test.setTimeout(600_000);
      await page.setViewportSize(viewport);
      await page.goto('/reports');
      await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible({ timeout: 90_000 });
      const problems = [];
      for (const rid of REPORT_IDS) {
        page.server.errors.length = 0;
        await page.evaluate((to) => {
          window.history.pushState({}, '', to);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }, `/reports/${rid}`);
        const header = page.getByTestId('report-header');
        try {
          await expect(header).toBeVisible({ timeout: 20_000 });
        } catch {
          problems.push(`${rid}: header not visible`);
          continue;
        }
        await page.waitForTimeout(400);
        if (await page.getByText('This report could not be displayed').isVisible()) problems.push(`${rid}: crashed`);
        const overflow = await pageOverflow(page);
        if (overflow > 0) problems.push(`${rid}: page overflows by ${overflow}px`);
        if (page.server.errors.length) problems.push(`${rid}: ${page.server.errors.join(' | ')}`);
        if (['gstr-1', 'trial-balance', 'stock-summary'].includes(rid)) await shot(page, `${viewport.width}-${rid}`);
      }
      expect(problems).toEqual([]);
    });
  }
});
