// E2E for report actions (⋮ menu, Print, Download PDF, Share) on every report page, in a real browser.
// Backend is mocked in-browser (no DB, no network). Optional: REPORTS_SHOT_DIR=/some/dir saves screenshots.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const catalogSrc = fs.readFileSync(path.join(here, '../src/features/reports/reportCatalog.js'), 'utf8');
const REPORT_IDS = Array.from(catalogSrc.matchAll(/\bid: '([a-z0-9-]+)'/g), (m) => m[1]);

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const P1 = '11111111-1111-4111-8111-111111111111';
const today = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const invId = (n) => `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`;
const INVOICES = Array.from({ length: 150 }, (_, i) => ({
  id: invId(i + 1), type: 'SALE_INVOICE', prefix: 'INV-', number: `INV-${String(i + 1).padStart(4, '0')}`, date: ISO, dueDate: '2099-12-31',
  partyId: P1, partyName: 'Ravi Traders', total: 1000 + i, paidAmount: 0, balance: 1000 + i, status: 'UNPAID', paymentMode: 'CREDIT',
  createdBy: 'u1', subtotal: 1000 + i, lines: [],
}));
const CATEGORY_MENU_KEYS = Array.from(catalogSrc.matchAll(/menuKey: '([a-z0-9.-]+)'/g), (m) => m[1]);
const SHOTS = process.env.REPORTS_SHOT_DIR;
const shot = async (page, name) => {
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
};

test.beforeEach(async ({ page }) => {
  const server = { errors: [], created: [], revoked: [], listQueries: [] };
  page.server = server;
  page.on('pageerror', (e) => server.errors.push(e.message.slice(0, 300)));

  await page.addInitScript(({ firm }) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
    sessionStorage.setItem('taxzilla_jwt_token', token);
    sessionStorage.setItem('taxzilla_active_business_id', firm);
    sessionStorage.setItem('taxzilla_active_firm_id', firm);
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm] }));
    // Record what the print frame would print instead of opening the OS dialog. Reports print through the shared
    // document engine, which names its frame (taxzilla-print-frame) after appending it, so the id is checked at print time.
    const append = Node.prototype.appendChild;
    Node.prototype.appendChild = function appendChild(child) {
      const out = append.call(this, child);
      if (child && child.tagName === 'IFRAME' && child.contentWindow) {
        const own = child.contentWindow.print.bind(child.contentWindow);
        child.contentWindow.print = () => {
          if (child.id !== 'taxzilla-print-frame') return own();
          const d = child.contentDocument;
          window.__printed = (window.__printed || []).concat({
            title: d.title, rows: d.querySelectorAll('tbody tr').length, buttons: d.querySelectorAll('button, nav, aside').length,
            text: d.body.innerText.slice(0, 4000), html: `<!doctype html>${d.documentElement.outerHTML}`,
          });
        };
      }
      return out;
    };
    window.print = () => { window.__appPrinted = (window.__appPrinted || 0) + 1; };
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

    if (p === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM] },
        firms: [{ id: FIRM, name: 'Test Firm', gstin: '33AABCT1234F1Z5' }], activeFirm: { id: FIRM, name: 'Test Firm', gstin: '33AABCT1234F1Z5' },
        menuKeys: ['home', 'reports', 'sale', 'sale.sale-invoices', 'parties', 'items', 'purchase', 'utilities', 'utilities.accountant-access',
          ...CATEGORY_MENU_KEYS],
        organization: { id: 'o1', name: 'Org' },
      });
    }
    if (req.method() === 'GET' && p === '/sales/invoices') {
      return json({ content: INVOICES, totalElements: INVOICES.length, page: 0, size: 500, totalPages: 1, last: true });
    }
    if (req.method() === 'GET' && p === '/parties') return json({ content: [{ id: P1, name: 'Ravi Traders', type: 'CUSTOMER' }], last: true });
    if (p === '/accountant-access/options') {
      return json({ maxLinkDays: 365, firms: [{ id: FIRM, name: 'Test Firm', gstin: '33AABCT1234F1Z5', categories: ['transaction', 'gst', 'party'], canExport: true }] });
    }
    if (p === '/accountant-access/links' && req.method() === 'GET') {
      server.listQueries.push(Object.fromEntries(url.searchParams.entries()));
      const content = server.created.map((c, i) => ({
        id: `link-${i}`, recipientName: c.recipientName, recipientEmail: c.recipientEmail, status: server.revoked.includes(`link-${i}`) ? 'REVOKED' : 'ACTIVE',
        expiresAt: '2099-01-01T00:00:00Z', viewCount: 0, reportCount: 1, canManage: true,
      }));
      return json({ content, totalElements: content.length, last: true });
    }
    if (p === '/accountant-access/links' && req.method() === 'POST') {
      const body = JSON.parse(req.postData() || '{}');
      server.created.push(body);
      const i = server.created.length - 1;
      return json({
        url: '/shared/reports#t=e2e-token',
        link: { dataPreparing: false, snapshot: { status: 'READY', rowCount: 150, firmCount: 1 }, summary: { id: `link-${i}`, recipientName: body.recipientName, recipientEmail: body.recipientEmail, expiresAt: '2099-01-01T00:00:00Z' } },
      }, 201);
    }
    const revoke = p.match(/^\/accountant-access\/links\/([^/]+)\/revoke$/);
    if (revoke) {
      server.revoked.push(revoke[1]);
      return json({ summary: { id: revoke[1], status: 'REVOKED' } });
    }
    if (req.method() === 'GET') return json([]);
    return json({});
  });
});

const openReport = async (page, id) => {
  await page.goto(`/reports/${id}`);
  await expect(page.getByTestId('report-header')).toBeVisible({ timeout: 30000 });
  await page.waitForTimeout(300);
};

const inViewport = async (page, locator) => {
  const box = await locator.boundingBox();
  const vp = page.viewportSize();
  return box && box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width + 0.5 && box.y + box.height <= vp.height + 0.5;
};

test('every report page has a working ⋮ menu that opens, stays on screen and closes on an outside click', async ({ page }) => {
  test.setTimeout(600_000);
  const problems = [];
  for (const id of REPORT_IDS) {
    await openReport(page, id);
    const button = page.getByTestId('report-action-menu-button');
    if ((await button.count()) !== 1) {
      problems.push(`${id}: ${await button.count()} menu buttons`);
      continue;
    }
    await button.click();
    const menu = page.getByTestId('report-action-menu');
    if (!(await menu.isVisible())) { problems.push(`${id}: menu did not open`); continue; }
    if (!(await inViewport(page, menu))) problems.push(`${id}: menu outside the viewport`);
    for (const action of ['share', 'print', 'pdf']) {
      if ((await page.getByTestId(`report-action-${action}`).count()) !== 1) problems.push(`${id}: no ${action}`);
    }
    // Topmost element at the menu's centre is the menu itself (not clipped or covered).
    const onTop = await menu.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 20);
      return el.contains(hit);
    });
    if (!onTop) problems.push(`${id}: menu covered by another element`);
    await page.mouse.click(5, 5);
    if (await menu.isVisible()) problems.push(`${id}: menu did not close on outside click`);
  }
  expect(page.server.errors).toEqual([]);
  expect(problems).toEqual([]);
});

test('Print prints the complete report (all rows) in the print layout, not the app screen', async ({ page }) => {
  await openReport(page, 'sale');
  await expect(page.getByText('INV-0150').first()).toBeVisible({ timeout: 20000 });
  await page.getByTestId('report-action-menu-button').click();
  await shot(page, 'report-actions-menu-desktop');
  await page.getByTestId('report-action-print').click();
  await expect.poll(() => page.evaluate(() => (window.__printed || []).length)).toBe(1);
  const printed = (await page.evaluate(() => window.__printed))[0];
  expect(printed.rows).toBe(150 + 1); // 150 invoices + totals row
  expect(printed.buttons).toBe(0);
  expect(printed.text).toContain('Test Firm');
  expect(printed.text).toContain('Sale Invoices');
  expect(printed.title).toMatch(/^Sale-Invoices-\d{4}-\d{2}-\d{2}$/);
  expect(await page.evaluate(() => window.__appPrinted || 0)).toBe(0);

  // The print page itself, rendered by Chromium's print engine on A4: several pages, every invoice present.
  const printPage = await page.context().newPage();
  await printPage.setContent(printed.html);
  const pdf = await printPage.pdf({ preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
  expect(pages).toBeGreaterThan(2);
  if (SHOTS) fs.writeFileSync(path.join(SHOTS, 'sale-invoices-print.pdf'), pdf);
  await printPage.close();
});

test('legacy report Print button prints the report layout (Day Book) instead of window.print()', async ({ page }) => {
  await openReport(page, 'day-book');
  await page.getByRole('button', { name: /print report/i }).first().click();
  await expect.poll(() => page.evaluate(() => (window.__printed || []).length)).toBe(1);
  const printed = (await page.evaluate(() => window.__printed))[0];
  expect(printed.text).toContain('Day Book');
  expect(printed.rows).toBe(150); // every transaction of the day, not only the rows on screen
  expect(printed.text.toUpperCase()).toContain('TOTAL MONEY-IN'); // footer totals shown outside the table (labels print in capitals)
  expect(printed.text.toUpperCase()).not.toContain('PRINT / SHARE'); // the row-actions column is not printed
  expect(printed.text).toContain('Period');
  expect(printed.buttons).toBe(0);
  expect(await page.evaluate(() => window.__appPrinted || 0)).toBe(0);
  if (SHOTS) {
    const printPage = await page.context().newPage();
    await printPage.setContent(printed.html);
    fs.writeFileSync(path.join(SHOTS, 'day-book-print.pdf'), await printPage.pdf({ preferCSSPageSize: true }));
    await printPage.close();
  }
});

test('Download PDF saves a real multi-page PDF named after the report and date', async ({ page }) => {
  await openReport(page, 'sale');
  await expect(page.getByText('INV-0150').first()).toBeVisible({ timeout: 20000 });
  await page.getByTestId('report-action-menu-button').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('report-action-pdf').click()]);
  expect(download.suggestedFilename()).toBe(`Sale-Invoices-${ISO}.pdf`);
  const file = await download.path();
  const bytes = fs.readFileSync(file);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  expect((bytes.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length).toBeGreaterThan(2);
  if (SHOTS) fs.copyFileSync(file, path.join(SHOTS, download.suggestedFilename()));
  await expect(page.getByTestId('report-action-notice')).toContainText('downloaded');
});

test('mobile: the menu opens inside the screen and the Share sheet fits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openReport(page, 'gstr-1');
  await page.getByTestId('report-action-menu-button').click();
  const menu = page.getByTestId('report-action-menu');
  await expect(menu).toBeVisible();
  expect(await inViewport(page, menu)).toBe(true);
  await shot(page, 'report-actions-menu-mobile');
  await page.getByTestId('report-action-share').click();
  const modal = page.getByTestId('share-report-modal');
  await expect(modal).toBeVisible();
  expect(await inViewport(page, modal)).toBe(true);
  await shot(page, 'share-report-mobile');
});

test('Share: shares one report view-only, shows the link, lists the share and revokes it', async ({ page }) => {
  await openReport(page, 'day-book');
  await page.getByTestId('report-action-menu-button').click();
  await page.getByTestId('report-action-share').click();
  const modal = page.getByTestId('share-report-modal');
  await expect(modal).toContainText('Day Book');
  await expect(modal.getByText('View only')).toBeVisible();
  await modal.getByLabel('Recipient name *').fill('CA Meera');
  await modal.getByLabel('Recipient email *').fill('meera@ca.in');
  await modal.getByLabel('Message (optional)').fill('Q3 review');
  await shot(page, 'share-report-form');
  await modal.getByRole('button', { name: 'Share view-only access' }).dblclick();
  await expect(page.getByTestId('share-report-success')).toContainText('Shared with CA Meera');
  expect(page.server.created).toHaveLength(1);
  expect(page.server.created[0]).toMatchObject({ firmIds: [FIRM], reports: [{ categoryKey: 'transaction', reportKey: 'day-book' }], description: 'Q3 review' });
  expect(page.server.listQueries.some((q) => q.reportKey === 'day-book' && q.firmId === FIRM)).toBe(true);
  await expect(modal.locator('#share-report-url')).toHaveValue(/\/shared\/reports#t=e2e-token$/);
  await shot(page, 'share-report-success');

  await modal.getByRole('button', { name: 'Revoke' }).click();
  await modal.getByRole('button', { name: 'Revoke access' }).click();
  await expect.poll(() => page.server.revoked).toEqual(['link-0']);
  await expect(modal).toContainText('Revoked');
});
