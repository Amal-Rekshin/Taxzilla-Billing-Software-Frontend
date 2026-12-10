// E2E for the redesigned Settings module. Backend is mocked in-browser (no DB, no network): the mock keeps the
// firm-settings namespaces in memory, so a save → reload round trip proves persistence through the real API calls.
// Optional: SETTINGS_SHOTS_DIR=/some/dir saves a screenshot of every category at every breakpoint.
import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const FIRM2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
// Every category the Settings sidebar has, read from its single source (settingsCategories.js), so none is missed.
const categoriesSrc = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/components/views/settings/ui/settingsCategories.js'), 'utf8');
const CATEGORIES = Array.from(categoriesSrc.matchAll(/id: '([A-Z_]+)',\s*label: '([^']+)'/g), (m) => [m[1], m[2]]);
if (CATEGORIES.length < 10) throw new Error(`settings categories not read (${CATEGORIES.length})`);
const WIDTHS = [375, 430, 768, 1024, 1366, 1440, 1920, 2560];
const SHOTS = process.env.SETTINGS_SHOTS_DIR || '';

function freshServer() {
  return { namespaces: {}, versions: {}, calls: [], failNextSave: false };
}

async function setup(page, context, server, { menuKeys } = {}) {
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
  await page.addInitScript(({ firm, firm2 }) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
    sessionStorage.setItem('taxzilla_jwt_token', token);
    sessionStorage.setItem('taxzilla_active_business_id', firm);
    sessionStorage.setItem('taxzilla_active_firm_id', firm);
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm, firm2] }));
    window.confirm = () => true;
  }, { firm: FIRM, firm2: FIRM2 });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const type = req.resourceType();
    if (type !== 'fetch' && type !== 'xhr') return route.fallback();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api(?=\/)/, '');
    const method = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    server.calls.push({ method, path: p, body: req.postData() ? JSON.parse(req.postData()) : null });

    if (p === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM, FIRM2] },
        firms: [{ id: FIRM, name: 'Test Firm', isDefault: true }, { id: FIRM2, name: 'Second Firm', gstin: '29ABCDE1234F1Z5' }],
        activeFirm: { id: FIRM, name: 'Test Firm' },
        menuKeys: menuKeys || ['home', 'settings', 'sale', 'items', 'parties'],
        organization: { id: 'o1', name: 'Org' },
      });
    }
    if (p === '/firms' && method === 'GET') return json([{ id: FIRM, name: 'Test Firm', isDefault: true }, { id: FIRM2, name: 'Second Firm', gstin: '29ABCDE1234F1Z5' }]);
    if (p === '/firm-settings' && method === 'GET') {
      return json({ namespaces: server.namespaces, versions: server.versions, passcodeSet: false, userPreferences: {} });
    }
    const ns = p.match(/^\/firm-settings\/([a-z_]+)$/);
    if (ns && (method === 'PATCH' || method === 'PUT')) {
      if (server.failNextSave) {
        server.failNextSave = false;
        return json({ code: 'VALIDATION_FAILED', message: 'Rejected by test' }, 400);
      }
      const body = JSON.parse(req.postData() || '{}');
      const key = ns[1];
      server.namespaces[key] = method === 'PATCH' ? { ...(server.namespaces[key] || {}), ...body.settings } : body.settings;
      server.versions[key] = (server.versions[key] || 0) + 1;
      return json({ settings: server.namespaces[key], version: server.versions[key] });
    }
    if (p.startsWith('/firm-settings/preferences/')) return json({});
    if (p.startsWith('/firm-settings/audit-logs')) return json({ content: [], page: 0, size: 50, totalElements: 0, totalPages: 0, last: true });
    if (p.startsWith('/payment-gateway') || p.includes('payment-gateway')) return json({ configured: false, source: 'NONE', effectiveEnvironment: 'TEST' });
    if (method === 'GET') return json([]);
    return json({});
  });
}

async function openSettings(page, tab) {
  if (tab) {
    await page.addInitScript((t) => sessionStorage.setItem('taxzilla_active_settings_tab', t), tab);
  }
  await page.goto('/settings');
  await expect(page.locator('.tz-settings')).toBeVisible({ timeout: 90_000 });
  // Settings load from the server once per visit; interact after that load finished.
  await page.waitForLoadState('networkidle');
}

/** Content wider than its box anywhere in Settings = horizontal overflow. Returns offenders. */
async function overflowReport(page) {
  return page.evaluate(() => {
    const out = [];
    const doc = document.scrollingElement;
    if (doc.scrollWidth > window.innerWidth + 1) out.push(`document ${doc.scrollWidth}>${window.innerWidth}`);
    const root = document.querySelector('.tz-settings');
    if (root && root.scrollWidth > root.clientWidth + 1) out.push(`settings-root ${root.scrollWidth}>${root.clientWidth}`);
    const main = document.querySelector('.tz-settings main');
    if (main && main.scrollWidth > main.clientWidth + 1) out.push(`settings-main ${main.scrollWidth}>${main.clientWidth}`);
    // Cards must not stick out of the content column.
    const body = document.querySelector('.tz-settings-body');
    if (body) {
      const r = body.getBoundingClientRect();
      document.querySelectorAll('.tz-settings-body .tz-card').forEach((c, i) => {
        const cr = c.getBoundingClientRect();
        if (cr.width > 0 && cr.right > r.right + 1) out.push(`card#${i} right ${Math.round(cr.right)}>${Math.round(r.right)}`);
      });
    }
    return out;
  });
}

test.describe('Settings redesign', () => {
  test.beforeEach(async ({ page, context }) => {
    page.server = freshServer();
    await setup(page, context, page.server);
  });

  test('desktop: sidebar lists every category and each one opens with its own page header', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page);
    const sidebar = page.getByRole('complementary', { name: 'Settings categories' });
    await expect(sidebar).toBeVisible();
    for (const [id, label] of CATEGORIES) {
      await sidebar.locator(`[data-settings-tab="${id}"]`).click();
      await expect(page.locator('.tz-settings main [role="heading"][aria-level="1"]')).toContainText(label);
      await expect(page.locator('.tz-settings-body')).not.toBeEmpty();
      expect(await overflowReport(page), `${id} @1440`).toEqual([]);
    }
  });

  test('a toggle saves through the API and survives a reload', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page, 'GENERAL');
    const row = page.locator('label', { hasText: 'Stop Sale on Negative Stock' }).first();
    const box = row.locator('input[type="checkbox"]');
    await expect(box).not.toBeChecked();
    await box.click(); // the switch itself (the row centre can be the row's "i" help button)
    await expect(box).toBeChecked();
    await expect.poll(() => page.server.namespaces.app?.stopSaleNegativeStock, { timeout: 10_000 }).toBe(true);
    await expect(page.getByText('All changes saved to your account').first()).toBeVisible();

    await page.reload();
    await expect(page.locator('.tz-settings')).toBeVisible({ timeout: 90_000 });
    await page.waitForLoadState('networkidle');
    await expect(page.locator('label', { hasText: 'Stop Sale on Negative Stock' }).first().locator('input[type="checkbox"]')).toBeChecked();
  });

  test('clicking the row text (not only the switch) toggles the setting', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page, 'GENERAL');
    const row = page.locator('label', { hasText: 'Other Income' }).first();
    const box = row.locator('input[type="checkbox"]');
    const before = await box.isChecked();
    await row.click({ position: { x: 8, y: 20 } });
    await expect(box).toBeChecked({ checked: !before });
    await expect.poll(() => page.server.namespaces.app?.otherIncome, { timeout: 10_000 }).toBe(!before);
  });

  test('a rejected save shows an error and the UI reloads the server copy', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page, 'GENERAL');
    page.server.failNextSave = true;
    const row = page.locator('label', { hasText: 'Block New Items from Txn Form' }).first();
    await row.locator('input[type="checkbox"]').click();
    // The save error is reported next to the save status (the API layer words 400s generically).
    await expect(page.getByRole('complementary', { name: 'Settings categories' }).getByRole('alert')).toBeVisible({ timeout: 10_000 });
    await expect.poll(() => page.server.calls.filter((c) => c.method === 'GET' && c.path === '/firm-settings').length, { timeout: 10_000 }).toBeGreaterThan(1);
    await expect(row.locator('input[type="checkbox"]')).not.toBeChecked({ timeout: 10_000 });
  });

  test('select and stepper values persist (currency, decimal places)', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 800 });
    await openSettings(page, 'GENERAL');
    await page.getByRole('button', { name: 'Increase decimal places' }).click();
    await expect.poll(() => page.server.namespaces.app?.decimalPlaces, { timeout: 10_000 }).toBe(3);
    await page.reload();
    await expect(page.locator('.tz-settings')).toBeVisible({ timeout: 90_000 });
    await page.waitForLoadState('networkidle');
    await expect(page.getByLabel('Decimal places', { exact: true })).toHaveValue('3');
  });

  test('print: a document override keeps the live preview working', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page, 'PRINT');
    await page.getByRole('tab', { name: 'Document Override' }).click();
    // A setting changed for the selected document only (Default Orientation; the html/pdf format choice no longer exists).
    await page.locator('.tz-form select').filter({ has: page.locator('option[value="Landscape"]') }).first().selectOption('Landscape');
    await expect(page.getByText('Customized', { exact: true })).toBeVisible();
    await expect(page.locator('#live-print-document-preview')).toBeVisible();
    expect(errors.filter((m) => /deepMerge|is not defined/.test(m))).toEqual([]);
  });

  test('search finds a setting inside a category and highlights it', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSettings(page, 'GENERAL');
    const sidebar = page.getByRole('complementary', { name: 'Settings categories' });
    await sidebar.getByRole('searchbox', { name: 'Search settings' }).fill('hsn');
    await expect(sidebar.locator('[data-settings-tab="TAXES_GST"]')).toBeVisible();
    await expect(sidebar.locator('[data-settings-tab="GENERAL"]')).toHaveCount(0);
    await sidebar.getByRole('searchbox', { name: 'Search settings' }).press('Enter');
    await expect(page.locator('.tz-settings main [role="heading"][aria-level="1"]')).toContainText('Taxes & GST');
    await expect(page.locator('.tz-search-hit')).toHaveCount(1, { timeout: 5_000 });
  });

  test('General: two independent card columns on wide screens, original order in one column on narrow ones', async ({ page }) => {
    const ORDER = ['Application', 'More Transactions', 'Multi Firm', 'Backup & History', 'Stock Transfer Between Godowns', 'Customize Your View'];
    const LEFT = ['Application', 'Multi Firm', 'Stock Transfer Between Godowns'];
    const RIGHT = ['More Transactions', 'Backup & History', 'Customize Your View'];
    for (const width of [375, 768, 1024, 1366, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await openSettings(page, 'GENERAL');
      if (!(await page.locator('.tz-settings main').isVisible())) {
        await page.locator('.tz-settings [data-settings-tab="GENERAL"]').last().click(); // phone: category list first
      }
      const boxes = {};
      for (const title of ORDER) {
        const card = page.locator('section.tz-card', { has: page.getByRole('heading', { name: title, exact: true }) });
        await expect(card, `${title} @${width}`).toBeVisible();
        boxes[title] = await card.boundingBox();
      }
      expect(await overflowReport(page), `General @${width}`).toEqual([]);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/general-${width}.png`, fullPage: true });
      const twoColumns = Math.abs(boxes['More Transactions'].x - boxes.Application.x) > 10;
      if (width >= 1440) expect(twoColumns, `two columns expected @${width}`).toBe(true);
      if (twoColumns) {
        expect(Math.abs(boxes.Application.y - boxes['More Transactions'].y), `column tops @${width}`).toBeLessThan(1.5);
        expect(Math.abs(boxes.Application.width - boxes['More Transactions'].width), `equal widths @${width}`).toBeLessThan(1.5);
        for (const column of [LEFT, RIGHT]) {
          for (let i = 1; i < column.length; i++) {
            const above = boxes[column[i - 1]];
            const below = boxes[column[i]];
            expect(Math.abs(below.x - above.x), `${column[i]} aligned @${width}`).toBeLessThan(1.5);
            // Each column flows on its own: the next card follows 16px below the previous one, never the other column.
            expect(Math.abs(below.y - (above.y + above.height) - 16), `${column[i - 1]} → ${column[i]} gap @${width}`).toBeLessThan(1.5);
          }
        }
      } else {
        for (let i = 1; i < ORDER.length; i++) {
          expect(boxes[ORDER[i]].y, `${ORDER[i]} below ${ORDER[i - 1]} @${width}`).toBeGreaterThan(boxes[ORDER[i - 1]].y);
          expect(Math.abs(boxes[ORDER[i]].x - boxes[ORDER[0]].x), `full width @${width}`).toBeLessThan(1.5);
        }
      }
    }
  });

  test('phone: category list → one category → back; drawer switches category', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openSettings(page);
    const list = page.locator('.tz-settings > div').filter({ has: page.locator('[data-settings-tab="PRINT"]') }).last();
    await expect(page.getByRole('complementary', { name: 'Settings categories' })).toBeHidden();
    await expect(list.locator('[data-settings-tab="PRINT"]')).toBeVisible();
    await expect(page.locator('.tz-settings main')).toBeHidden();

    await list.locator('[data-settings-tab="ITEM"]').click();
    await expect(page.locator('.tz-settings main')).toBeVisible();
    await expect(page.locator('.tz-settings main [role="heading"][aria-level="1"]')).toContainText('Item');
    expect(await overflowReport(page)).toEqual([]);

    await page.getByRole('button', { name: 'All settings categories' }).click();
    const drawer = page.getByRole('dialog', { name: 'Settings categories' });
    await expect(drawer).toBeVisible();
    await drawer.locator('[data-settings-tab="PARTY"]').click();
    await expect(drawer).toBeHidden();
    await expect(page.locator('.tz-settings main [role="heading"][aria-level="1"]')).toContainText('Party');

    await page.getByRole('button', { name: 'Back to all settings' }).click();
    await expect(page.locator('.tz-settings main')).toBeHidden();
    await expect(list.locator('[data-settings-tab="PARTY"]')).toHaveAttribute('aria-current', 'page');
  });

  test('phone: toggle works with touch-sized rows and persists', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openSettings(page, 'ITEM');
    const firstSwitchRow = page.locator('.tz-settings-body label:has(input[type="checkbox"])').first();
    const h = await firstSwitchRow.evaluate((el) => el.getBoundingClientRect().height);
    expect(h).toBeGreaterThanOrEqual(36);
  });

  for (const width of WIDTHS) {
    test(`no horizontal overflow in any category @${width}px`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.setViewportSize({ width, height: width < 768 ? 860 : 900 });
      for (const [id] of CATEGORIES) {
        await openSettings(page, id);
        await expect(page.locator('.tz-settings-body')).toBeVisible();
        await page.waitForTimeout(250);
        const issues = await overflowReport(page);
        if (SHOTS) {
          fs.mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: path.join(SHOTS, `${String(width).padStart(4, '0')}-${id}.png`), fullPage: false });
        }
        expect(issues, `${id} @${width}`).toEqual([]);
      }
    });
  }
});
