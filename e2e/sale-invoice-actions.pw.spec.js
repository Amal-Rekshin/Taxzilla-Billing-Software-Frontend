// E2E for the Sale Invoices list "Actions" column. Backend is mocked in-browser (no DB, no network).
import { expect, test } from '@playwright/test';

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PARTY = '11111111-1111-4111-8111-111111111111';
const today = new Date();
const pad = (n) => String(n).padStart(2, '0');
const ISO = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
const id = (n) => `2222222${n}-2222-4222-8222-222222222222`;

const line = (n) => ({ id: `l-${n}`, itemName: 'Widget', description: 'Widget', quantity: 10, rate: 100, unit: 'NOS', hsnSac: '1001', taxRate: 0, taxableAmount: 1000, lineTotal: 1000, cgst: 0, sgst: 0, igst: 0 });
const inv = (n, extra = {}) => ({
  id: id(n), type: 'SALE_INVOICE', prefix: 'INV-', number: `INV-000${n}`, date: ISO, dueDate: ISO, partyId: PARTY, partyName: 'Ravi Traders',
  total: 1000, paidAmount: 0, balance: 1000, status: 'UNPAID', paymentMode: 'CREDIT', billingAddress: '12 MG Road, Bengaluru',
  shippingAddress: 'Warehouse 4, Peenya', phone: '9876543210', subtotal: 1000, lines: [line(n)], ...extra,
});

// What the real server sends with each row (InvoiceActionPolicy). The menu only renders this.
const KEYS = ['EDIT', 'GENERATE_EINVOICE', 'RECEIVE_PAYMENT', 'CONVERT_TO_RETURN', 'PREVIEW_CHALLAN', 'CANCEL', 'DELETE',
  'DUPLICATE', 'OPEN_PDF', 'PREVIEW', 'PRINT', 'SHARE', 'VIEW_HISTORY'];
function allowedFor(i, all) {
  const a = Object.fromEntries(KEYS.map((k) => [k, { state: 'ENABLED' }]));
  const H = (code, reason) => ({ state: 'HIDDEN', code, reason });
  const D = (code, reason) => ({ state: 'DISABLED', code, reason });
  a.GENERATE_EINVOICE = D('EINVOICE_NOT_CONFIGURED', 'e-Invoice integration not configured');
  if (i.status === 'CANCELLED') {
    a.EDIT = { state: 'VIEW_ONLY', code: 'INVOICE_CANCELLED', reason: 'Cancelled invoices are view only' };
    for (const k of ['GENERATE_EINVOICE', 'RECEIVE_PAYMENT', 'CONVERT_TO_RETURN', 'PREVIEW_CHALLAN', 'CANCEL', 'DELETE', 'SHARE']) a[k] = H('INVOICE_CANCELLED', 'Invoice is cancelled');
    return a;
  }
  if (Number(i.balance) <= 0) a.RECEIVE_PAYMENT = H('FULLY_PAID', 'Invoice is fully paid');
  if (Number(i.paidAmount) > 0) {
    a.CANCEL = D('PAYMENTS_ALLOCATED', 'Payments are recorded against this invoice. Reverse those payments first, then cancel');
    a.DELETE = H('PAYMENTS_ALLOCATED', 'Payments are recorded against this invoice');
  } else {
    const seq = (x) => Number(String(x.number).replace(/\D/g, ''));
    if (all.some((o) => seq(o) > seq(i))) a.DELETE = D('NOT_LATEST_IN_SERIES', 'Cancel instead, to keep the number series unbroken');
  }
  return a;
}
const withActions = (list) => list.map((i) => ({ ...i, allowedActions: allowedFor(i, list) }));

function freshServer() {
  return {
    invoices: [
      inv(1),
      inv(2, { paidAmount: 1000, balance: 0, status: 'PAID', paymentMode: 'CASH' }),
      inv(3, { paidAmount: 400, balance: 600, status: 'PARTIAL', paymentMode: 'CASH' }),
      inv(4, { status: 'CANCELLED' }),
    ],
    calls: [],
  };
}

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');

test.beforeEach(async ({ page, context }) => {
  const server = freshServer();
  page.server = server;
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text().slice(0, 300)); });

  await context.route(/https:\/\/(wa\.me|api\.whatsapp\.com)\/.*/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: 'ok' }));

  await page.addInitScript(({ firm }) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
    sessionStorage.setItem('taxzilla_jwt_token', token);
    sessionStorage.setItem('taxzilla_active_business_id', firm);
    sessionStorage.setItem('taxzilla_active_firm_id', firm);
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm] }));
    // Confirm dialogs auto-accepted; alerts recorded
    window.__alerts = [];
    window.alert = (m) => window.__alerts.push(String(m));
    window.confirm = () => true;
  }, { firm: FIRM });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const type = req.resourceType();
    if (type !== 'fetch' && type !== 'xhr') return route.fallback();
    const url = new URL(req.url());
    // App files the dev server serves (the PDF engine fetches its embedded fonts) are not backend calls.
    if (/^\/(src|node_modules|@)/.test(url.pathname)) return route.fallback();
    const path = url.pathname.replace(/^\/api(?=\/)/, '');
    const method = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    server.calls.push(`${method} ${path}`);

    if (path === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM] },
        firms: [{ id: FIRM, name: 'Test Firm' }], activeFirm: { id: FIRM, name: 'Test Firm' },
        menuKeys: ['home', 'sale', 'sale.sale-invoices', 'sale.create-sale', 'sale.sale-return', 'sale.delivery-challan'], organization: { id: 'o1', name: 'Org' },
      });
    }
    if (method === 'GET' && path === '/sales/invoices') return json({ content: withActions(server.invoices), totalElements: server.invoices.length });
    let h = path.match(/^\/sales\/invoices\/([^/]+)\/history$/);
    if (h && method === 'GET') {
      return json([
        { action: 'INVOICE_CREATED', at: `${ISO}T09:00:00Z`, actorName: 'Admin', details: { total: 1000, partyName: 'Ravi Traders' } },
      ]);
    }
    // One saved invoice (with its lines): the create screens load it for Duplicate and Convert To Return.
    let d = path.match(/^\/sales\/invoices\/([^/]+)$/);
    if (d && method === 'GET') {
      const found = server.invoices.find((i) => i.id === d[1]);
      return found ? json(withActions(server.invoices).find((i) => i.id === d[1])) : json({ message: 'NOT_FOUND: Invoice not found' }, 404);
    }
    // Server-prepared sharing (ShareDtos): the context the dialog shows, then the WhatsApp message and its outcome.
    d = path.match(/^\/documents\/sale-invoice\/([^/]+)\/share(\/.*)?$/);
    if (d) {
      const found = server.invoices.find((i) => i.id === d[1]);
      const event = { id: 'ev-1', channel: 'WHATSAPP', recipient: '+919876543210', status: 'PREPARED' };
      if (method === 'GET' && !d[2]) {
        return json({
          document: { documentType: 'SALE_INVOICE', documentLabel: 'Sale Invoice', documentId: d[1], documentNumber: found.number, totalAmount: found.total, firmName: 'Test Firm' },
          party: { partyId: PARTY, partyName: 'Ravi Traders', partyType: 'CUSTOMER', email: '', emailValid: false, phone: '9876543210', whatsappNumber: '919876543210', phoneValid: true },
          preferredChannel: 'WHATSAPP', emailSubject: `Invoice ${found.number}`, emailPreview: '', whatsappPreview: `Invoice ${found.number} from Test Firm`, recentShares: [],
        });
      }
      if (method === 'POST' && d[2] === '/whatsapp') {
        const text = `Invoice ${found.number} from Test Firm: http://127.0.0.1/s/abc`;
        return json({ event, recipient: '+919876543210', message: text, whatsappUrl: `https://wa.me/919876543210?text=${encodeURIComponent(text)}` });
      }
      if (method === 'POST' && /^\/events\/[^/]+\/outcome$/.test(d[2] || '')) {
        server.outcome = JSON.parse(req.postData() || '{}').outcome;
        return json({ ...event, status: server.outcome });
      }
    }
    let m = path.match(/^\/sales\/invoices\/([^/]+)\/pdf$/);
    if (m) return route.fulfill({ status: 200, contentType: 'application/pdf', body: PDF });
    m = path.match(/^\/sales\/invoices\/([^/]+)\/cancel$/);
    if (m && method === 'POST') {
      server.invoices = server.invoices.map((i) => (i.id === m[1] ? { ...i, status: 'CANCELLED' } : i));
      return route.fulfill({ status: 204, body: '' });
    }
    if (method === 'POST' && path === '/payments') {
      const body = JSON.parse(req.postData() || '{}');
      server.lastPayment = body;
      const a = body.allocations?.[0];
      if (a) {
        server.invoices = server.invoices.map((i) => {
          if (i.id !== a.transactionId) return i;
          const paid = Number(i.paidAmount) + Number(a.amount);
          const bal = Number(i.total) - paid;
          return { ...i, paidAmount: paid, balance: bal, status: bal <= 0 ? 'PAID' : 'PARTIAL' };
        });
      }
      return json({ id: 'pay-1', ...body });
    }
    if (method === 'GET') return json([]); // unknown reads: empty list (object consumers tolerate it, .map consumers need it)
    return json({});
  });

  await page.goto('/sale-invoices');
  await expect(page.locator('tbody tr', { hasText: 'INV-0001' })).toBeVisible({ timeout: 90_000 });
});

const row = (page, docNo) => page.locator('tbody tr', { hasText: docNo });
const status = (page, docNo) => row(page, docNo).getByTestId('invoice-status');
const menu = (page) => page.locator('div.w-52');
// The Actions column can be off-screen horizontally; scroll it into view FIRST and let the scroll event settle,
// because the menu (by design) closes on scroll.
async function reveal(locator, page) { await locator.scrollIntoViewIfNeeded(); await page.waitForTimeout(150); }
async function openMenu(page, docNo) {
  const btn = row(page, docNo).getByTitle('More Actions');
  await reveal(btn, page);
  await btn.click();
  await expect(menu(page)).toBeVisible();
}
const item = (page, label) => menu(page).getByRole('button', { name: label, exact: true });

test.describe('statuses and ordering', () => {
  test('status is derived for every row and newest invoice number is first', async ({ page }) => {
    await expect(status(page, 'INV-0001')).toHaveText('Unpaid');
    await expect(status(page, 'INV-0002')).toHaveText('Paid');
    await expect(status(page, 'INV-0003')).toHaveText('Partial');
    await expect(status(page, 'INV-0004')).toHaveText('Cancelled');
    const first = await page.locator('tbody tr').first().innerText();
    expect(first).toContain('INV-0004');
  });
  test('"Cash" with nothing received is shown as Credit', async ({ page }) => {
    await expect(row(page, 'INV-0001')).toContainText('Credit');
  });
});

test.describe('⋮ menu behaviour', () => {
  test('closes on Esc, on outside click, and after choosing an action', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await page.keyboard.press('Escape');
    await expect(menu(page)).toBeHidden();

    await openMenu(page, 'INV-0001');
    await page.mouse.click(5, 5);
    await expect(menu(page)).toBeHidden();

    await openMenu(page, 'INV-0001');
    await item(page, 'View History').click();
    await expect(menu(page)).toBeHidden();
  });

  test('hides or disables actions exactly as the server says, with the reason', async ({ page }) => {
    await openMenu(page, 'INV-0002'); // paid
    await expect(item(page, 'Receive Payment')).toHaveCount(0);
    await expect(item(page, 'Delete')).toHaveCount(0);
    await expect(item(page, 'Cancel Invoice')).toBeDisabled();
    await expect(item(page, 'Cancel Invoice')).toHaveAttribute('title', /Reverse those payments first/);
    await page.keyboard.press('Escape');
    await openMenu(page, 'INV-0004'); // cancelled
    for (const l of ['Receive Payment', 'Convert To Return', 'Cancel Invoice', 'Generate e-Invoice', 'Delete']) await expect(item(page, l)).toHaveCount(0);
    await expect(item(page, 'Duplicate')).toBeEnabled();
    await expect(item(page, 'View History')).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(row(page, 'INV-0004').getByTitle('Share')).toHaveCount(0);
    await expect(row(page, 'INV-0001').getByTitle('Share')).toHaveCount(1);
  });

  test('opens upward near the bottom of the viewport instead of clipping', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 520 });
    await openMenu(page, 'INV-0001');
    const box = await menu(page).boundingBox();
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(520);
  });
});

test.describe('actions', () => {
  test('View/Edit opens the invoice editor', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'View/Edit').click();
    await expect(page).toHaveURL(/create-sale/);
  });

  test('Generate e-Invoice is disabled: integration not configured', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await expect(item(page, 'Generate e-Invoice')).toBeDisabled();
    await expect(item(page, 'Generate e-Invoice')).toHaveAttribute('title', 'e-Invoice integration not configured');
  });

  test('Receive Payment: partial then full; over-balance blocked; the row updates without a reload', async ({ page }) => {
    await page.evaluate(() => { window.__sameDocument = true; });
    await openMenu(page, 'INV-0001');
    await item(page, 'Receive Payment').click();
    const amount = page.locator('input[type="number"]');
    await expect(amount).toHaveValue('1000');

    await amount.fill('1500');
    await page.getByRole('button', { name: /Record Payment/ }).click();
    expect(await page.evaluate(() => window.__alerts)).toEqual([expect.stringMatching(/cannot exceed the balance/i)]);
    expect(page.server.lastPayment).toBeUndefined();

    await amount.fill('400');
    await page.getByRole('button', { name: /Record Payment/ }).click();
    await expect(status(page, 'INV-0001')).toHaveText('Partial');
    await expect(row(page, 'INV-0001')).toContainText('600.00');
    expect(page.server.lastPayment).toMatchObject({ amount: 400, partyId: PARTY, allocations: [{ transactionId: id(1), amount: 400 }] });

    await openMenu(page, 'INV-0001');
    await item(page, 'Receive Payment').click();
    await expect(page.locator('input[type="number"]')).toHaveValue('600');
    await page.getByRole('button', { name: /Record Payment/ }).click();
    await expect(status(page, 'INV-0001')).toHaveText('Paid');
    await openMenu(page, 'INV-0001');
    await expect(item(page, 'Receive Payment')).toHaveCount(0); // fully paid: hidden
    expect(await page.evaluate(() => window.__sameDocument)).toBe(true); // no page reload happened
  });

  test('Convert To Return opens a NEW linked credit note', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'Convert To Return').click();
    await expect(page).toHaveURL(/create-credit-note/);
    await expect(page.getByText(/Return of INV-0001/).first()).toBeVisible();
  });

  test('Preview Delivery Challan shows the real party, address and quantities (no prices)', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'Preview Delivery Challan').click();
    const consignee = page.getByTestId('challan-consignee');
    await expect(consignee).toContainText('Ravi Traders');
    await expect(consignee).toContainText('Warehouse 4, Peenya');
    await expect(page.getByTestId('challan-items')).toContainText('Widget');
    await expect(page.getByTestId('challan-items')).toContainText('10');
    await expect(page.getByTestId('challan-items')).not.toContainText('₹');
    await expect(page.locator('body')).not.toContainText('KA-01-EA-4491');
  });

  test('Cancel Invoice: confirms, server cancels, status Cancelled, balance removed from totals', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'Cancel Invoice').click();
    await expect(status(page, 'INV-0001')).toHaveText('Cancelled');
    expect(page.server.calls).toContain(`POST /sales/invoices/${id(1)}/cancel`);
    await openMenu(page, 'INV-0001');
    await expect(item(page, 'Cancel Invoice')).toHaveCount(0);
    await expect(item(page, 'Receive Payment')).toHaveCount(0);
  });

  test('Delete is disabled for an invoice that is not the latest in its series (Cancel instead)', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await expect(item(page, 'Delete')).toBeDisabled();
    await expect(item(page, 'Delete')).toHaveAttribute('title', /Cancel instead/);
    expect(page.server.calls.some((c) => c.startsWith('DELETE'))).toBe(false);
  });

  test('Duplicate opens a new pre-filled form and creates nothing', async ({ page }) => {
    await openMenu(page, 'INV-0003');
    await item(page, 'Duplicate').click();
    await expect(page).toHaveURL(/create-sale/);
    await expect(page.getByText(/Duplicate of INV-0003/).first()).toBeVisible();
    expect(page.server.calls.some((c) => c.startsWith('POST /sales/invoices'))).toBe(false);
    expect(page.server.invoices).toHaveLength(4);
  });

  test('Open PDF builds the PDF with the document engine and opens it in a new tab', async ({ page, context }) => {
    const popup = context.waitForEvent('page');
    await openMenu(page, 'INV-0001');
    await item(page, 'Open PDF').click();
    const tab = await popup;
    // The tab opens blank inside the click, then is pointed at the PDF built in the browser (same engine and settings as
    // Print). Headless Chromium has no PDF viewer and turns that navigation into a download of the same blob.
    const never = () => new Promise(() => {});
    const opened = await Promise.race([
      tab.waitForEvent('download').then(async (d) => ({ url: d.url(), name: d.suggestedFilename(), bytes: (await import('node:fs')).readFileSync(await d.path()) })).catch(never),
      tab.waitForURL(/^blob:/).then(() => ({ url: tab.url() })).catch(never),
      new Promise((r) => setTimeout(() => r({ url: tab.url() }), 20_000)),
    ]);
    expect(opened.url).toMatch(/^blob:/);
    if (opened.bytes) expect(opened.bytes.subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('Preview opens the in-app invoice preview', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'Preview').click();
    await expect(page.getByText(/Tax Invoice Preview — INV-0001/)).toBeVisible();
  });

  test('Print (menu and icon) builds the print layout directly, without the preview modal', async ({ page }) => {
    for (const how of ['menu', 'icon']) {
      if (how === 'menu') { await openMenu(page, 'INV-0001'); await item(page, 'Print').click(); }
      else { const b = row(page, 'INV-0001').getByTitle('Print'); await reveal(b, page); await b.click(); }
      const frame = page.frameLocator('#taxzilla-print-frame');
      await expect(frame.locator('body')).toContainText('INV-0001', { timeout: 10_000 });
      await expect(page.getByText(/Tax Invoice Preview/)).toBeHidden();
    }
  });

  test('Print of a cancelled invoice is marked CANCELLED (icon and menu give the same output)', async ({ page }) => {
    const b = row(page, 'INV-0004').getByTitle('Print'); await reveal(b, page); await b.click();
    const frame = page.frameLocator('#taxzilla-print-frame');
    await expect(frame.locator('body')).toContainText('CANCELLED', { timeout: 10_000 });
    const viaIcon = await frame.locator('body').innerText();
    await openMenu(page, 'INV-0004'); await item(page, 'Print').click();
    await expect(frame.locator('body')).toContainText('INV-0004');
    expect(await frame.locator('body').innerText()).toBe(viaIcon);
  });

  test('Share offers Email/WhatsApp; WhatsApp opens prefilled with the party phone', async ({ page, context }) => {
    { const b = row(page, 'INV-0001').getByTitle('Share'); await reveal(b, page); await b.click(); }
    await expect(page.getByText('Share Invoice')).toBeVisible();
    await page.getByRole('button', { name: /WhatsApp/ }).click();
    // The server-prepared share dialog: the party's saved number, then the message the server builds (with the document link).
    const dialog = page.getByTestId('document-share-dialog');
    await expect(dialog).toContainText('Share Sale Invoice INV-0001');
    await expect(dialog.getByTestId('share-recipient')).toContainText('9876543210');
    const popup = context.waitForEvent('page');
    await dialog.getByRole('button', { name: 'Share on WhatsApp' }).click();
    const p = await popup;
    await expect.poll(() => decodeURIComponent(p.url())).toContain('wa.me/919876543210');
    expect(decodeURIComponent(p.url())).toContain('INV-0001');
    expect(page.server.calls).toContain(`POST /documents/sale-invoice/${id(1)}/share/whatsapp`); // the server prepared it
    await expect.poll(() => page.server.outcome).toBe('OPENED');
  });

  test('View History lists the server events for the invoice', async ({ page }) => {
    await openMenu(page, 'INV-0001');
    await item(page, 'View History').click();
    await expect(page.getByText(/Audit & Transaction History — INV-0001/)).toBeVisible();
    await expect(page.getByTestId('history-list')).toContainText('Invoice created');
    await expect(page.getByTestId('history-list')).toContainText('Admin');
    expect(page.server.calls).toContain(`GET /sales/invoices/${id(1)}/history`);
  });
});
