// E2E for items 10–12: server-computed Trial Balance / GSTR-1, long lists that mount only what is in view, and the lean
// login page. Backend is mocked in-browser (no DB, no network).
import { expect, test } from '@playwright/test';

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const today = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const uuid = (prefix, n) => `${prefix}-2222-4222-8222-${String(n).padStart(12, '0')}`;
const N_PARTIES = 1200;
const N_INVOICES = 600;

const signedIn = async (page) => page.addInitScript(({ firm }) => {
  const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
  const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
  sessionStorage.setItem('taxzilla_jwt_token', token);
  sessionStorage.setItem('taxzilla_active_business_id', firm);
  sessionStorage.setItem('taxzilla_active_firm_id', firm);
  sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm] }));
}, { firm: FIRM });

test.beforeEach(async ({ page }) => {
  const server = { errors: [], calls: [] };
  page.server = server;
  page.on('pageerror', (e) => server.errors.push(e.message.slice(0, 300)));
  await page.route('**/*', async (route) => {
    const req = route.request();
    const type = req.resourceType();
    if (type !== 'fetch' && type !== 'xhr') return route.fallback();
    const url = new URL(req.url());
    const p = url.pathname.replace(/^\/api(?=\/)/, '');
    server.calls.push(`${req.method()} ${p}`);
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (p === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM] },
        firms: [{ id: FIRM, name: 'Test Firm', gstin: '29ABCDE1234F1Z5' }], activeFirm: { id: FIRM, name: 'Test Firm', gstin: '29ABCDE1234F1Z5' },
        menuKeys: ['home', 'reports', 'reports.report-sale', 'reports.report-gstr-1', 'sale', 'sale.sale-invoices', 'parties', 'items'], organization: { id: 'o1', name: 'Org' },
      });
    }
    if (req.method() === 'GET' && p === '/reports/trial-balance') {
      return json({
        asOf: ISO, basis: 'LEDGER', difference: 0, balanced: true, totalDebit: 70000, totalCredit: 70000,
        accounts: [
          { accountKey: 'acct:cash', accountName: 'Cash in Hand', accountType: 'ASSET', balance: 50000 },
          ...Array.from({ length: 800 }, (_, i) => ({ accountKey: `party:${i}`, accountCode: '1200', accountName: `Debtor ${String(i).padStart(4, '0')}`, accountType: 'ASSET', balance: 25 })),
          { accountKey: 'name:sales', accountCode: '4000', accountName: 'Sales Revenue', accountType: 'INCOME', balance: -70000 },
        ],
      });
    }
    if (req.method() === 'GET' && p === '/reports/gstr-1') {
      return json({
        sellerGstin: '29ABCDE1234F1Z5',
        b2b: [{ id: 'i1', buyerGstin: '27AAAAA0000A1Z5', partyName: 'Reg Buyer', invoiceNo: 'INV-SRV-1', date: ISO, placeOfSupply: '27', invoiceType: 'R', reverseCharge: 'N', invoiceValue: 11800, taxableValue: 10000, igst: 1800, cgst: 0, sgst: 0, cess: 0, items: [{ taxRate: 18, taxableValue: 10000, igst: 1800, cgst: 0, sgst: 0, cess: 0 }] }],
        b2cl: [], exp: [], cdnr: [],
        b2cs: [{ supplyType: 'INTRA', placeOfSupply: '29', typ: 'OE', taxRate: 18, taxableValue: 10000, igst: 0, cgst: 900, sgst: 900, cess: 0 }],
        docIssue: [],
      });
    }
    if (req.method() === 'GET' && p === '/parties') {
      const content = Array.from({ length: N_PARTIES }, (_, i) => ({ id: uuid('11111111', i), name: `Party ${String(i).padStart(5, '0')}`, type: 'CUSTOMER', currentBalance: 10 }));
      return json({ content, totalElements: content.length, page: 0, size: content.length, totalPages: 1, last: true });
    }
    if (req.method() === 'GET' && p === '/sales/invoices') {
      const content = Array.from({ length: N_INVOICES }, (_, i) => ({
        id: uuid('33333333', i), type: 'SALE_INVOICE', prefix: 'INV-', number: `INV-${String(i).padStart(5, '0')}`, date: ISO, dueDate: '2099-12-31',
        partyId: uuid('11111111', 1), partyName: 'Party 00001', total: 1000, paidAmount: 0, balance: 1000, status: 'UNPAID', paymentMode: 'CREDIT', subtotal: 1000, lines: [],
      }));
      return json({ content, totalElements: content.length, page: 0, size: 1000, totalPages: 1, last: true });
    }
    if (req.method() === 'GET') return json([]);
    return json({});
  });
});

test('login page loads without the app shell or data stores; reaching the form prefetches the app', async ({ page }) => {
  // No idle prefetch during the check, so only the pointer can start it.
  await page.addInitScript(() => { window.requestIdleCallback = () => 0; });
  const modules = [];
  page.on('request', (r) => modules.push(new URL(r.url()).pathname));
  await page.goto('/login');
  await expect(page.locator('input[type="password"]').first()).toBeVisible({ timeout: 90_000 });
  const before = modules.filter((m) => /\/src\/(App\.jsx|utils\/(sales|items|parties)Storage\.js)$/.test(m));
  expect(before).toEqual([]);
  await page.locator('input[type="password"]').first().hover();
  await expect.poll(() => modules.some((m) => m.endsWith('/src/App.jsx')), { timeout: 30_000 }).toBe(true);
  expect(page.server.errors).toEqual([]);
});

test('Trial Balance shows the server totals, no difference, and groups 800 debtors under one virtualised row', async ({ page }) => {
  await signedIn(page);
  await page.goto('/reports/trial-balance');
  await expect(page.getByTestId('tb-total-debit')).toHaveText('₹ 70,000.00', { timeout: 90_000 });
  await expect(page.getByTestId('tb-difference')).toContainText('Balanced');
  await expect(page.getByText('(800 parties)')).toBeVisible();
  await page.getByTestId('tb-group-1200').click();
  const rows = page.getByTestId('tb-group-rows-1200');
  await expect(rows).toContainText('Debtor 0000');
  expect(await rows.locator('span.truncate').count()).toBeLessThan(80);
  expect(page.server.calls).toContain('GET /reports/trial-balance');
  expect(page.server.errors).toEqual([]);
});

test('GSTR-1 lists the server rows', async ({ page }) => {
  await signedIn(page);
  await page.goto('/reports/gstr-1');
  await expect(page.getByText('INV-SRV-1').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText(/B2C \(small\)/).first()).toBeVisible();
  expect(page.server.calls).toContain('GET /reports/gstr-1');
  expect(page.server.errors).toEqual([]);
});

test('1,200 parties: only the visible rows are mounted and scrolling reaches the end', async ({ page }) => {
  await signedIn(page);
  await page.goto('/parties');
  const list = page.getByTestId('party-list-virtual');
  await expect(list).toBeVisible({ timeout: 90_000 });
  await expect(list).toContainText('Party 00000');
  expect(await list.locator('[data-index]').count()).toBeLessThan(80);
  await list.evaluate((el) => { el.parentElement.scrollTop = el.parentElement.scrollHeight; });
  await expect(list).toContainText(`Party ${String(N_PARTIES - 1).padStart(5, '0')}`);
  expect(page.server.errors).toEqual([]);
});

test('Sale Invoices "All" mounts 200 rows at a time and adds more on scroll', async ({ page }) => {
  await signedIn(page);
  await page.goto('/sale-invoices');
  await expect(page.getByText('INV-00599').first()).toBeVisible({ timeout: 90_000 });
  await page.getByRole('button', { name: 'All', exact: true }).click();
  const rows = page.locator('tbody tr[title^="Double-click"]');
  await expect(rows).toHaveCount(200);
  await expect(page.getByTestId('invoice-rows-more')).toContainText('Showing 200 of 600 invoices');
  await page.getByTestId('invoice-rows-more').scrollIntoViewIfNeeded();
  await expect.poll(() => rows.count()).toBeGreaterThan(200);
  expect(page.server.errors).toEqual([]);
});
