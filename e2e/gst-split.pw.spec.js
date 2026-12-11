// E2E: the GST split on a created invoice follows the buyer's state. Backend mocked in-browser (no DB, no network).
//
//   Tamil Nadu company -> Karnataka party:  print shows IGST only
//   Tamil Nadu company -> Tamil Nadu party: print shows CGST + SGST only
//
// The mocked POST /sales/invoices applies the same rules as the real TransactionService
// (GSTIN/state table -> place of supply -> GstCalculator, tax-inclusive aware); the real classes are covered by JUnit.
import { expect, test } from '@playwright/test';

const FIRM = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const KA_PARTY = '11111111-1111-4111-8111-111111111111';
const TN_PARTY = '22222222-2222-4222-8222-222222222222';
const TN_GSTIN = '33AAACT2727Q1Z3';
const KA_GSTIN = '29AABCU9603R1ZJ';

const parties = [
  { id: KA_PARTY, name: 'Mysore Traders', type: 'CUSTOMER', gstin: KA_GSTIN, stateCode: '29', phone: '9876543210', billingAddress: 'MG Road, Bengaluru', currentBalance: 0, openingBalance: 0, creditLimit: 0 },
  { id: TN_PARTY, name: 'Chennai Stores', type: 'CUSTOMER', gstin: TN_GSTIN, stateCode: '33', phone: '9876543211', billingAddress: 'Anna Salai, Chennai', currentBalance: 0, openingBalance: 0, creditLimit: 0 },
];

const ITEM = { id: '44444444-4444-4444-8444-444444444444', name: 'Notebook', type: 'PRODUCT', hsnSac: '4820', salePrice: 231, purchasePrice: 150, taxRate: 5, priceIncludesTax: true, unitName: 'NOS', currentStock: 100, openingStock: 100 };

const STATE_BY_CODE = { 29: 'Karnataka', 33: 'Tamil Nadu' };
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Mirrors GstCalculator for tax-inclusive / exclusive lines and the intra / inter split.
function priceInvoice(body, businessState, posState) {
  const intra = businessState === posState;
  let taxableTotal = 0; let cgstTotal = 0; let sgstTotal = 0; let igstTotal = 0; let subtotal = 0;
  const lines = body.lines.map((l, i) => {
    const gross = l.quantity * l.rate;
    const factor = 1 + (l.taxRate || 0) / 100;
    const taxable = r2(l.priceIncludesTax ? gross / factor : gross);
    const tax = r2(l.priceIncludesTax ? gross - taxable : taxable * (l.taxRate || 0) / 100);
    const cgst = intra ? r2(tax / 2) : 0;
    const sgst = intra ? r2(tax - cgst) : 0;
    const igst = intra ? 0 : tax;
    taxableTotal += taxable; cgstTotal += cgst; sgstTotal += sgst; igstTotal += igst; subtotal += gross;
    return {
      id: `l-${i}`, ...l, itemName: l.itemName, taxableAmount: taxable, cgst, sgst, igst, lineTotal: r2(taxable + cgst + sgst + igst),
      extraDataJson: JSON.stringify({ priceIncludesTax: !!l.priceIncludesTax }), priceIncludesTax: !!l.priceIncludesTax,
    };
  });
  return {
    lines, subtotal: r2(subtotal), taxableTotal: r2(taxableTotal), cgstTotal: r2(cgstTotal), sgstTotal: r2(sgstTotal), igstTotal: r2(igstTotal),
    total: r2(taxableTotal + cgstTotal + sgstTotal + igstTotal),
  };
}

function freshServer() { return { invoices: [], created: [], rejected: [], calls: [] }; }

test.beforeEach(async ({ page }) => {
  const server = freshServer();
  page.server = server;
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));

  await page.addInitScript(({ firm, gstin }) => {
    const b64 = (o) => btoa(JSON.stringify(o)).replace(/=/g, '');
    const token = `${b64({ alg: 'none' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 36000 })}.sig`;
    sessionStorage.setItem('taxzilla_jwt_token', token);
    sessionStorage.setItem('taxzilla_active_business_id', firm);
    sessionStorage.setItem('taxzilla_active_firm_id', firm);
    sessionStorage.setItem('taxzilla_auth_user', JSON.stringify({ id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [firm] }));
    // The company is in Tamil Nadu.
    localStorage.setItem('taxzilla_user_profile_admin@test.in', JSON.stringify({ id: firm, businessName: 'Madurai Mills', gstin, stateName: 'Tamil Nadu', stateCode: '33' }));
    window.__alerts = [];
    window.alert = (m) => window.__alerts.push(String(m));
    window.confirm = () => true;
  }, { firm: FIRM, gstin: TN_GSTIN });

  await page.route('**/*', async (route) => {
    const req = route.request();
    const type = req.resourceType();
    if (type !== 'fetch' && type !== 'xhr') return route.fallback();
    const url = new URL(req.url());
    const path = url.pathname.replace(/^\/api(?=\/)/, '');
    const method = req.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    server.calls.push(`${method} ${path}`);

    if (path === '/auth/me') {
      return json({
        user: { id: 'u1', email: 'admin@test.in', name: 'Admin', accountType: 'ADMIN', role: 'ROLE_ADMIN', roleId: 'ROLE_ADMIN', firmIds: [FIRM] },
        firms: [{ id: FIRM, name: 'Madurai Mills' }], activeFirm: { id: FIRM, name: 'Madurai Mills' },
        menuKeys: ['home', 'sale', 'sale.sale-invoices', 'sale.create-sale'], organization: { id: 'o1', name: 'Org' },
      });
    }
    if (method === 'GET' && path === `/businesses/${FIRM}`) {
      return json({ id: FIRM, name: 'Madurai Mills', gstin: TN_GSTIN, stateName: 'Tamil Nadu', stateCode: '33' });
    }
    if (method === 'GET' && path === '/parties') return json({ content: parties, totalElements: parties.length });
    if (method === 'GET' && path === '/items') return json({ content: [ITEM], totalElements: 1 });
    if (method === 'GET' && path === '/sales/invoices') return json({ content: server.invoices, totalElements: server.invoices.length });
    if (method === 'GET' && path === '/sales/invoices/next-number') return json({ number: 'INV-0001', prefix: 'INV-' });
    if (method === 'POST' && path === '/sales/invoices') {
      const body = JSON.parse(req.postData() || '{}');
      server.created.push(body);
      const businessState = '33'; // from the business GSTIN
      const party = parties.find((p) => p.id === body.partyId);
      const posState = body.placeOfSupplyStateCode
        ? String(body.placeOfSupplyStateCode).replace(/\D/g, '') || Object.entries(STATE_BY_CODE).find(([, n]) => n === body.placeOfSupplyStateCode)?.[0]
        : party?.gstin?.slice(0, 2);
      if (!posState) {
        server.rejected.push(body);
        return json({ status: 422, message: 'State of supply is missing for this party.' }, 422);
      }
      const priced = priceInvoice(body, businessState, posState);
      const saved = {
        id: `33333333-3333-4333-8333-33333333333${server.invoices.length}`, type: 'SALE_INVOICE', prefix: '', number: body.number || 'INV-0001',
        date: body.date, dueDate: body.dueDate, partyId: body.partyId, partyName: body.partyName, paymentTerms: body.paymentTerms,
        priceTaxType: body.priceTaxType, placeOfSupplyStateCode: posState, paidAmount: 0, balance: priced.total, status: 'UNPAID',
        paymentMode: 'CREDIT', billingAddress: body.billingAddress, phone: body.phone, roundOff: 0, ...priced,
      };
      server.invoices.unshift(saved);
      return json(saved, 201);
    }
    if (method === 'GET') return json([]);
    return json({});
  });
});

// ---------------------------------------------------------------------------------------------------------------------
const selectParty = async (page, name) => {
  await page.getByPlaceholder(/search by name|party/i).first().click();
  await page.getByText(name, { exact: true }).first().click();
};

const headerIndex = async (page, re) => (await page.locator('thead th').allInnerTexts()).findIndex((h) => re.test(h));

// One tax-inclusive line: 6 x 231 at 5% GST (taxable 1,320, tax 66, total 1,386).
async function fillInclusiveLine(page) {
  const row = page.locator('tbody tr').first();
  await row.getByPlaceholder('Enter item name...').fill('Notebook');
  await row.getByPlaceholder('HSN').fill('4820');

  // Price per unit includes tax.
  await page.locator('thead th', { hasText: /PRICE\/UNIT/i }).click();
  await page.locator('div.w-32').getByRole('button', { name: 'With Tax', exact: true }).click();

  const price = row.locator('td').nth(await headerIndex(page, /PRICE\/UNIT/i)).locator('input').first();
  await price.fill('231');
  await row.getByPlaceholder('1').first().fill('6');
  await row.locator('td').nth(await headerIndex(page, /^\s*TAX/i)).locator('select').selectOption('GST@5%');
  await expect(row.locator('td').last().locator('..').getByText(/1,386\.00/).first()).toBeVisible();
}

async function createInvoice(page, partyName, { state } = {}) {
  await page.goto('/create-sale');
  await selectParty(page, partyName);
  if (state !== undefined) await page.locator('select').filter({ has: page.locator('option', { hasText: 'Karnataka' }) }).selectOption(state);
  await fillInclusiveLine(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
}

// The invoice list is where Print lives.
async function printSavedInvoice(page) {
  await expect(page).toHaveURL(/sale-invoices/, { timeout: 15_000 });
  const row = page.locator('tbody tr', { hasText: 'INV-0001' });
  await expect(row).toBeVisible();
  const btn = row.getByTitle('Print');
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  const frame = page.frameLocator('#taxzilla-print-frame');
  await expect(frame.locator('body')).toContainText('INV-0001', { timeout: 15_000 });
  return frame;
}

test('Tamil Nadu company -> Karnataka party: the print shows IGST only', async ({ page }) => {
  await createInvoice(page, 'Mysore Traders');

  // The request carries the buyer's real state, not a default.
  await expect.poll(() => page.server.created.length).toBe(1);
  const req = page.server.created[0];
  expect(req.placeOfSupplyStateCode).toBe('29');
  expect(req.lines[0]).toMatchObject({ quantity: 6, rate: 231, taxRate: 5, priceIncludesTax: true });

  const frame = await printSavedInvoice(page);
  await expect(frame.getByTestId('place-of-supply')).toHaveText('Karnataka (29)');
  // Table headers (the item table and the HSN tax summary, which carries the split): IGST, and no CGST / SGST anywhere.
  const header = (await frame.locator('thead').allInnerTexts()).join(' | ');
  expect(header).toContain('IGST');
  expect(header).not.toContain('CGST');
  expect(header).not.toContain('SGST');
  // Totals: IGST only, from the stored values.
  await expect(frame.getByTestId('summary-igst')).toContainText('66.00');
  await expect(frame.getByTestId('summary-cgst')).toHaveCount(0);
  await expect(frame.getByTestId('summary-sgst')).toHaveCount(0);
  await expect(frame.locator('body')).toContainText('1,320.00'); // taxable: the inclusive price with the tax taken out
  await expect(frame.locator('body')).toContainText('1,386.00'); // total = the entered price x quantity
  await expect(frame.getByTestId('gst-warning')).toHaveCount(0);
});

test('Tamil Nadu company -> Tamil Nadu party: the print shows CGST and SGST only', async ({ page }) => {
  await createInvoice(page, 'Chennai Stores');

  await expect.poll(() => page.server.created.length).toBe(1);
  expect(page.server.created[0].placeOfSupplyStateCode).toBe('33');

  const frame = await printSavedInvoice(page);
  await expect(frame.getByTestId('place-of-supply')).toHaveText('Tamil Nadu (33)');
  const header = (await frame.locator('thead').allInnerTexts()).join(' | ');
  expect(header).toContain('CGST');
  expect(header).toContain('SGST');
  expect(header).not.toContain('IGST');
  await expect(frame.getByTestId('summary-cgst')).toContainText('33.00'); // half the tax each
  await expect(frame.getByTestId('summary-sgst')).toContainText('33.00');
  await expect(frame.getByTestId('summary-igst')).toHaveCount(0);
  await expect(frame.locator('body')).toContainText('1,320.00');
  await expect(frame.locator('body')).toContainText('1,386.00');
});

test('a party with no known state blocks saving with a warning instead of guessing INTRA', async ({ page }) => {
  // A customer typed by name only (no saved party, no GSTIN, no state chosen).
  await page.goto('/create-sale');
  await page.getByPlaceholder(/search by name|party/i).first().click();
  await page.getByPlaceholder(/search by name|party/i).first().fill('Walk-in Wholesaler');
  await page.keyboard.press('Escape');
  await fillInclusiveLine(page);

  await expect(page.getByTestId('supply-warning')).toContainText(/state of supply/i);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await page.evaluate(() => window.__alerts)).length).toBeGreaterThan(0);
  expect((await page.evaluate(() => window.__alerts))[0]).toMatch(/state of supply/i);
  expect(page.server.created).toHaveLength(0); // nothing was sent
});

test('"Net 14 days" saves a due date 14 days after the invoice date', async ({ page }) => {
  await page.addInitScript(({ firm }) => {
    localStorage.setItem(`taxzilla_settings_${firm}`, JSON.stringify({ dueDatesPaymentTerms: true, paymentTermsList: ['Due on Receipt', 'Net 14 days', 'Net 30'] }));
  }, { firm: FIRM });
  await page.goto('/create-sale');
  await selectParty(page, 'Chennai Stores');

  const terms = page.locator('select').filter({ has: page.locator('option', { hasText: 'Net 14 days' }) });
  await terms.selectOption('Net 14 days');

  const plus = (days) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    const pad = (n) => String(n).padStart(2, '0');
    return { iso: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, shown: `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` };
  };
  await expect(page.getByText(plus(14).shown, { exact: true })).toBeVisible();

  await fillInclusiveLine(page);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.server.created.length).toBe(1);
  expect(page.server.created[0]).toMatchObject({ paymentTerms: 'Net 14 days', dueDate: plus(14).iso });
});
