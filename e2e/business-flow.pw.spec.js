/**
 * Full business flow on a NEW firm, against a real local backend, with a check after every step and the books proved to
 * the paisa at the end (trial balance, balance sheet, P&L, GSTR-1 from the server; GSTR-3B and Sale Summary by HSN as the
 * user sees them), plus a PDF of every document.
 *
 *   parties -> items -> quotation -> sale order -> challan -> invoices (same state, other state, line discount + round
 *   off, made from the challan, cash sale) -> payment-in (cash, bank, cheque cleared, cheque bounced) -> sale return ->
 *   purchase -> purchase return -> payment-out -> expense with GST -> bank transfer -> loan + EMI -> journal ->
 *   stock adjustment -> godown transfer
 *
 * Every expected figure below is worked out by hand from the documents (rates: rod 1,000 sale / 600 cost, chip 999 sale /
 * 700 cost, 18% GST, home state 29), not read back from the app.
 *
 * Needs a LOCAL backend and database (never a shared one): E2E_BACKEND_URL, E2E_FLOW_EMAIL, E2E_FLOW_PASSWORD (an
 * Admin or Owner who may create firms). Skipped without them.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

const BACKEND = process.env.E2E_BACKEND_URL;
const EMAIL = process.env.E2E_FLOW_EMAIL;
const PASSWORD = process.env.E2E_FLOW_PASSWORD;

test.skip(!BACKEND || !EMAIL || !PASSWORD, 'needs E2E_BACKEND_URL, E2E_FLOW_EMAIL and E2E_FLOW_PASSWORD (local backend)');
test.describe.configure({ mode: 'serial' });
test.setTimeout(240_000);

const pad = (n) => String(n).padStart(2, '0');
const now = new Date();
const TODAY = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
const FY_START = `${now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1}-04-01`;
const paise = (v) => Math.round(Number(v) * 100);
/** Equal to the paisa. */
const money = (actual, expected, what) => expect(paise(actual), what).toBe(paise(expected));

test('business flow on a new firm: every step checked, books to the paisa, a PDF for every document', async ({ page }) => {
  const ctx = await pwRequest.newContext({ baseURL: BACKEND });
  const headers = { 'content-type': 'application/json' };
  const call = async (method, path, body, okStatuses = [200, 201]) => {
    const r = await ctx.fetch(path, { method, headers, data: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    expect(okStatuses, `${method} ${path} -> ${r.status()} ${text.slice(0, 300)}`).toContain(r.status());
    try { return JSON.parse(text); } catch { return text; }
  };
  const get = (path) => call('GET', path);
  const post = (path, body) => call('POST', path, body ?? {});

  const login = await post('/auth/login', { email: EMAIL, password: PASSWORD });
  headers.Authorization = `Bearer ${login.accessToken}`;

  const firm = await post('/businesses', { name: `E2E Flow ${Date.now()}`, gstin: '29ABCDE1234F1Z5', stateCode: '29', stateName: 'Karnataka' });
  headers['X-Business-Id'] = firm.id;

  const stockOf = async (item) => Number((await get(`/items/${item.id}`)).currentStock);
  const balanceOf = async (party) => Number((await get(`/parties/${party.id}`)).currentBalance);
  const accountBalance = async (acct) => Number((await get('/accounts')).find((a) => a.id === acct.id).currentBalance);
  const tbBalance = async (name) => {
    const row = (await get(`/reports/trial-balance?asOf=${TODAY}`)).accounts.find((x) => x.accountName === name);
    return row ? Number(row.balance) : 0;
  };
  const docs = []; // [kind, id] for the PDF step

  // ---------------------------------------------------------------- parties and items
  let C1, C2, S1, ROD, CHIP, CASH, BANK;
  await test.step('parties', async () => {
    C1 = await post('/parties', { name: 'Customer Karnataka', type: 'CUSTOMER', stateCode: '29', gstin: '29AAAAA0000A1Z5' });
    C2 = await post('/parties', { name: 'Customer Maharashtra', type: 'CUSTOMER', stateCode: '27', gstin: '27AAAAA0000A1Z5' });
    S1 = await post('/parties', { name: 'Supplier Karnataka', type: 'SUPPLIER', stateCode: '29', gstin: '29BBBBB0000B1Z5' });
    for (const p of [C1, C2, S1]) money(await balanceOf(p), 0, `${p.name} opens at nil`);
  });
  await test.step('items with opening stock', async () => {
    ROD = await post('/items', { name: 'Steel Rod', type: 'PRODUCT', salePrice: 1000, purchasePrice: 600, taxRate: 18, hsnSac: '7214', unit: 'PCS', openingStock: 100 });
    CHIP = await post('/items', { name: 'Chip', type: 'PRODUCT', salePrice: 999, purchasePrice: 700, taxRate: 18, hsnSac: '8471', unit: 'PCS', openingStock: 50 });
    expect(await stockOf(ROD)).toBe(100);
    expect(await stockOf(CHIP)).toBe(50);
    CASH = (await get('/accounts')).find((a) => a.type === 'CASH');
    BANK = await post('/accounts', { name: 'HDFC Current', type: 'BANK', openingBalance: 0, bankName: 'HDFC', accountNumber: '1234567890', ifsc: 'HDFC0001234' });
    expect(CASH, 'a new firm has a cash account').toBeTruthy();
  });

  const line = (item, quantity, rate, extra = {}) => ({ itemId: item.id, itemName: item.name, hsnSac: item.hsnSac, unit: 'PCS', quantity, rate, taxRate: 18, ...extra });
  const doc = (party, lines, extra = {}) => ({ partyId: party.id, date: TODAY, autoNumber: true, placeOfSupplyStateCode: party.stateCode, lines, ...extra });

  // ---------------------------------------------------------------- quotation, order, challan
  let EST, SO, CH;
  await test.step('quotation and sale order: no stock, no ledger', async () => {
    EST = await post('/sales/estimates', doc(C1, [line(ROD, 3, 1000)]));
    SO = await post('/sales/orders', doc(C1, [line(ROD, 3, 1000)]));
    money(EST.total, 3540, 'quotation 3 x 1,000 + 18%');
    money(SO.total, 3540, 'sale order total');
    expect(await stockOf(ROD)).toBe(100);
    money(await balanceOf(C1), 0, 'quotation and order do not touch the party');
    docs.push(['estimate', EST.id], ['sale-order', SO.id]);
  });
  await test.step('delivery challan takes the goods out of stock', async () => {
    CH = await post('/sales/challans', doc(C1, [line(ROD, 3, 1000)]));
    expect(await stockOf(ROD)).toBe(97);
    money(await balanceOf(C1), 0, 'a challan is not a sale');
    docs.push(['delivery-challan', CH.id]);
  });

  // ---------------------------------------------------------------- invoice variants
  let INV1, INV2, INV3, INV4, INV5;
  await test.step('invoice, same state: 10 x 1,000 @18% = 11,800 (CGST 900 + SGST 900)', async () => {
    INV1 = await post('/sales/invoices', doc(C1, [line(ROD, 10, 1000)]));
    money(INV1.total, 11800, 'total');
    money(INV1.cgstTotal, 900, 'CGST');
    money(INV1.sgstTotal, 900, 'SGST');
    money(INV1.igstTotal ?? 0, 0, 'no IGST');
    expect(await stockOf(ROD)).toBe(87);
    money(await balanceOf(C1), 11800, 'receivable');
  });
  await test.step('invoice, other state: IGST 1,800', async () => {
    INV2 = await post('/sales/invoices', doc(C2, [line(ROD, 10, 1000)]));
    money(INV2.total, 11800, 'total');
    money(INV2.igstTotal, 1800, 'IGST');
    money(INV2.cgstTotal ?? 0, 0, 'no CGST');
    expect(await stockOf(ROD)).toBe(77);
  });
  await test.step('invoice, 5 x 999 @18% with 10% line discount = 5,305', async () => {
    INV3 = await post('/sales/invoices', doc(C1, [line(CHIP, 5, 999, { discountPercent: 10 })], { applyRoundOff: true }));
    money(INV3.total, 5305, 'total after round off');
    money(INV3.cgstTotal, 404.6, 'CGST');
    money(INV3.cgstTotal, INV3.sgstTotal, 'CGST = SGST');
    expect(await stockOf(CHIP)).toBe(45);
  });
  await test.step('invoice made from the challan: goods leave stock once, challan converted once', async () => {
    INV4 = await post(`/sales/challans/${CH.id}/convert-to-invoice`);
    money(INV4.total, 3540, 'total');
    expect(INV4.convertedFromId).toBe(CH.id);
    expect(await stockOf(ROD), 'already out with the challan').toBe(77);
    expect((await get(`/sales/challans/${CH.id}`)).status).toBe('CONVERTED');
    await call('POST', `/sales/challans/${CH.id}/convert-to-invoice`, {}, [409]);
  });
  await test.step('cash sale received at once', async () => {
    INV5 = await post('/sales/invoices', doc(C1, [line(ROD, 1, 1000)], { paymentMode: 'CASH', receivedNow: { amount: 1180, mode: 'CASH', accountId: CASH.id } }));
    money(INV5.total, 1180, 'total');
    expect(await stockOf(ROD)).toBe(76);
    money(await accountBalance(CASH), 1180, 'cash in hand');
    money(await balanceOf(C1), 11800 + 5305 + 3540, 'the cash sale leaves nothing due');
    expect([INV1, INV2, INV3, INV4, INV5].map((i) => i.number)).toEqual(['INV-0001', 'INV-0002', 'INV-0003', 'INV-0004', 'INV-0005']);
    docs.push(...[INV1, INV2, INV3, INV4, INV5].map((i) => ['sale-invoice', i.id]));
  });

  // ---------------------------------------------------------------- payment-in
  const pay = (party, direction, amount, mode, account, against, extra = {}) => post('/payments', {
    direction, partyId: party.id, accountId: account.id, date: TODAY, amount, mode,
    allocations: against ? [{ transactionId: against.id, amount }] : [], ...extra,
  });
  let P1, P2, Q1, Q2;
  await test.step('payment-in by cash and by bank settle invoice 1', async () => {
    P1 = await pay(C1, 'IN', 5000, 'CASH', CASH, INV1);
    P2 = await pay(C1, 'IN', 6800, 'BANK_TRANSFER', BANK, INV1);
    expect(P1.reference, 'receipts have their own series').toMatch(/^RCPT-/);
    expect(P2.reference).toMatch(/^RCPT-/);
    money(await accountBalance(CASH), 6180, 'cash');
    money(await accountBalance(BANK), 6800, 'bank');
    money(await balanceOf(C1), 5305 + 3540, 'invoice 1 settled');
    docs.push(['payment-in', P1.id], ['payment-in', P2.id]);
  });
  await test.step('cheque deposited and cleared; another cheque bounces', async () => {
    Q1 = await pay(C2, 'IN', 11800, 'CHEQUE', BANK, INV2, { reference: 'CHQ-001' });
    Q2 = await pay(C1, 'IN', 1000, 'CHEQUE', BANK, INV3, { reference: 'CHQ-002' });
    // A cheque is not in the bank until it is marked Cleared: the Cash & Bank book and the ledger agree at every step.
    money(await accountBalance(BANK), 6800, 'bank book: open cheques are not in the bank');
    money(await tbBalance('HDFC Current'), 6800, 'ledger: cheques are not in the bank yet');
    money(await tbBalance('Cheques Received - Pending Clearance'), 12800, 'ledger: both cheques pending');
    await post(`/accounts/cheques/${Q1.id}/deposit`, { sourceType: 'PAYMENT', bankAccountId: BANK.id, depositDate: TODAY });
    money(await accountBalance(BANK), 6800, 'bank book: a deposited cheque is still pending clearance');
    money(await tbBalance('HDFC Current'), 6800, 'ledger agrees');
    await post(`/accounts/cheques/${Q1.id}/status`, { sourceType: 'PAYMENT', status: 'CLEARED' });
    money(await accountBalance(BANK), 18600, 'bank book: the cleared cheque reaches the bank');
    money(await tbBalance('HDFC Current'), 18600, 'ledger: cleared cheque reaches the bank');
    money(await tbBalance('Cheques Received - Pending Clearance'), 1000, 'ledger: one cheque still pending');
    money(await balanceOf(C2), 0, 'customer 2 settled');
    await post(`/accounts/cheques/${Q2.id}/status`, { sourceType: 'PAYMENT', status: 'BOUNCED' });
    money(await accountBalance(BANK), 18600, 'bank book after the bounce');
    money(await tbBalance('HDFC Current'), 18600, 'ledger agrees');
    money(await tbBalance('Cheques Received - Pending Clearance'), 0, 'nothing pending');
    money(await balanceOf(C1), 5305 + 3540, 'bounced cheque is due again');
    docs.push(['payment-in', Q1.id], ['payment-in', Q2.id]);
  });

  // ---------------------------------------------------------------- returns and purchases
  let SR, PB, PR, PO;
  await test.step('sale return (credit note) against invoice 1', async () => {
    SR = await post('/sales/returns', doc(C1, [line(ROD, 1, 1000)], { convertedFromId: INV1.id }));
    money(SR.total, 1180, 'credit note');
    expect(await stockOf(ROD)).toBe(77);
    money(await balanceOf(C1), 5305 + 3540 - 1180, 'credit note lowers the receivable');
    docs.push(['sale-return', SR.id]);
  });
  await test.step('purchase bill and purchase return (debit note)', async () => {
    PB = await post('/purchases/bills', doc(S1, [line(ROD, 20, 600)]));
    money(PB.total, 14160, 'bill 20 x 600 + 18%');
    expect(await stockOf(ROD)).toBe(97);
    money(await balanceOf(S1), -14160, 'payable');
    PR = await post('/purchases/returns', doc(S1, [line(ROD, 2, 600)], { convertedFromId: PB.id }));
    money(PR.total, 1416, 'debit note');
    expect(await stockOf(ROD)).toBe(95);
    money(await balanceOf(S1), -12744, 'debit note lowers the payable');
    docs.push(['purchase-bill', PB.id], ['purchase-return', PR.id]);
  });
  await test.step('payment-out', async () => {
    PO = await pay(S1, 'OUT', 10000, 'BANK_TRANSFER', BANK, PB);
    money(await balanceOf(S1), -2744, 'payable after payment');
    money(await accountBalance(BANK), 8600, 'bank');
    docs.push(['payment-out', PO.id]);
  });

  // ---------------------------------------------------------------- money movements
  await test.step('expense with GST (rent 1,000 + 180)', async () => {
    const e = await post('/expenses', { name: 'Office rent', categoryName: 'Rent', accountId: CASH.id, date: TODAY, amount: 1180, taxAmount: 180, supplyType: 'INTRA' });
    money(e.amount, 1180, 'expense');
    money(await accountBalance(CASH), 5000, 'cash');
  });
  await test.step('bank transfer: cash deposited in the bank', async () => {
    await post('/accounts/transfers', { fromAccountId: CASH.id, toAccountId: BANK.id, amount: 2000, date: TODAY, note: 'Cash deposit' });
    money(await accountBalance(CASH), 3000, 'cash');
    money(await accountBalance(BANK), 10600, 'bank');
  });
  await test.step('loan and an EMI (8,885 = 7,885 principal + 1,000 interest)', async () => {
    const loan = await post('/api/loan-accounts', { name: 'Term loan', lender: 'SBI', sanctionedAmount: 100000, outstandingBalance: 100000, interestRate: 12, tenorMonths: 12, emiAmount: 8885, disbursedDate: TODAY });
    const after = await post(`/api/loan-accounts/${loan.id}/repayments`, { paidFromAccountId: BANK.id, amount: 8885, interestAmount: 1000, repaymentDate: TODAY });
    money(after.outstandingBalance, 92115, 'loan outstanding');
    money(await accountBalance(BANK), 1715, 'bank');
  });
  await test.step('journal: depreciation 500', async () => {
    const je = await post('/api/journal-entries', {
      voucherNo: 'JV-E2E-1', voucherType: 'JOURNAL', entryDate: TODAY, narration: 'Depreciation on furniture',
      lines: [{ account: 'Depreciation', debitAmount: 500, creditAmount: 0 }, { account: 'Accumulated Depreciation', debitAmount: 0, creditAmount: 500 }],
    });
    expect(je.id).toBeTruthy();
  });
  await test.step('stock adjustment: one damaged rod', async () => {
    await post(`/items/${ROD.id}/stock-adjustments`, { quantityChange: -1, date: TODAY, reason: 'Damaged' });
    expect(await stockOf(ROD)).toBe(94);
  });
  await test.step('godown transfer moves stock without changing the total', async () => {
    const second = await post('/godowns', { name: 'Warehouse 2', type: 'WAREHOUSE' });
    const godowns = await get('/godowns');
    const main = (Array.isArray(godowns) ? godowns : godowns.content).find((g) => g.id !== second.id);
    await post('/godowns/transfers', { date: TODAY, fromGodownId: main.id, toGodownId: second.id, fromGodown: main.name, toGodown: second.name, items: [{ itemId: ROD.id, name: ROD.name, transferQty: 5, quantity: 5 }] });
    expect(await stockOf(ROD)).toBe(94);
    expect(await stockOf(CHIP)).toBe(45);
  });

  // ---------------------------------------------------------------- books to the paisa
  const range = `?from=${FY_START}&to=${TODAY}&fromDate=${FY_START}&toDate=${TODAY}`;
  await test.step('trial balance: balanced, every ledger as worked out by hand', async () => {
    const tb = await get(`/reports/trial-balance${range}`);
    const byName = Object.fromEntries(tb.accounts.map((a) => [a.accountName, Number(a.balance)]));
    const debit = tb.accounts.reduce((s, a) => s + paise(a.debit), 0);
    const credit = tb.accounts.reduce((s, a) => s + paise(a.credit), 0);
    expect(debit, 'total debits = total credits').toBe(credit);
    const expected = {
      'Cash in Hand': 3000, 'HDFC Current': 1715, 'Customer Karnataka': 7665, 'Customer Maharashtra': 0, 'Supplier Karnataka': 2744,
      'Inventory Stock': 87900, // 94 rods x 600 + 45 chips x 700
      'Input CGST': 1062, 'Input SGST': 1062, // 1,080 bill + 90 rent - 108 debit note
      'Output CGST': 1574.6, 'Output SGST': 1574.6, 'Output IGST': 1800, // 900 + 404.6 + 270 + 90 - 90 credit note
      'Sales Revenue': 28495.5, 'Sales Returns': 1000, 'Round Off': 0.3,
      'Cost of Goods Sold': 17300, // 24 rods x 600 + 5 chips x 700 - 1 rod returned
      'Stock Adjustment / Loss': 600, 'Expense: Rent': 1000, 'Interest on Loan': 1000, 'Loan: Term loan': 92115,
      'Depreciation': 500, 'Accumulated Depreciation': 500,
    };
    for (const [name, amount] of Object.entries(expected)) money(Math.abs(byName[name] ?? 0), amount, `TB ${name}`);
  });
  let pnl;
  await test.step('profit and loss', async () => {
    pnl = await get(`/reports/profit-and-loss${range}`);
    money(pnl.totalSales, 28495.5, 'sales');
    money(pnl.totalSaleReturns, 1000, 'sale returns');
    money(pnl.totalPurchases, 12000, 'purchases');
    money(pnl.totalPurchaseReturns, 1200, 'purchase returns');
    money(pnl.openingStock, 95000, 'opening stock 100 x 600 + 50 x 700');
    money(pnl.closingStock, 87900, 'closing stock');
    money(pnl.costOfGoodsSold, 17900, 'opening + purchases - returns - closing (includes the damaged rod)');
    money(pnl.grossProfit, 9595.5, 'gross profit');
    // 28,495.50 + 0.30 round off - 1,000 returns - 17,900 cost - 1,000 rent - 1,000 interest - 500 depreciation
    money(pnl.netProfit, 7095.8, 'net profit');
    // Only real expenses are listed: not the bank account, not the accumulated depreciation.
    expect(pnl.expenseCategories).toEqual({ Rent: 1000, Depreciation: 500, 'Interest on Loan': 1000 });
  });
  await test.step('balance sheet balances with the profit', async () => {
    const bs = await get(`/reports/balance-sheet${range}`);
    const assets = bs.assets.reduce((s, a) => s + paise(a.amount), 0);
    const liabilities = bs.liabilities.reduce((s, a) => s + paise(a.amount), 0);
    const equity = (bs.equity || bs.capital || []).reduce((s, a) => s + paise(a.amount), 0);
    // cash + bank + debtors + stock + input CGST + input SGST - accumulated depreciation (a contra-asset)
    expect(assets, 'assets').toBe(paise(3000 + 1715 + 7665 + 87900 + 1062 + 1062 - 500));
    expect(liabilities + equity + paise(pnl.netProfit), 'liabilities + capital + profit = assets').toBe(assets);
  });
  await test.step('GSTR-1', async () => {
    const g = await get(`/reports/gstr-1${range}`);
    const b2b = Object.fromEntries(g.b2b.map((r) => [r.invoiceNo, r]));
    expect(Object.keys(b2b).sort()).toEqual(['INV-0001', 'INV-0002', 'INV-0003', 'INV-0004', 'INV-0005']);
    money(b2b['INV-0001'].cgst, 900, 'INV-0001 CGST'); money(b2b['INV-0001'].sgst, 900, 'INV-0001 SGST');
    money(b2b['INV-0002'].igst, 1800, 'INV-0002 IGST'); expect(b2b['INV-0002'].placeOfSupply).toBe('27');
    money(b2b['INV-0003'].taxableValue, 4495.5, 'INV-0003 taxable'); money(b2b['INV-0003'].invoiceValue, 5305, 'INV-0003 value');
    expect(g.cdnr.map((r) => r.invoiceNo)).toEqual([SR.number]);
    money(g.cdnr[0].cgst, 90, 'credit note CGST');
    const taxable = g.b2b.reduce((s, r) => s + paise(r.taxableValue), 0);
    expect(taxable, 'B2B taxable').toBe(paise(28495.5));
  });

  // ---------------------------------------------------------------- GSTR-3B and HSN as the user sees them
  await test.step('GSTR-3B and Sale Summary by HSN pages', async () => {
    const problems = [];
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
    page.on('pageerror', (e) => problems.push(`uncaught: ${e.message}`));
    await page.goto('/login');
    await page.fill('#login-email', EMAIL);
    await page.fill('#login-password', PASSWORD);
    await page.click('#btn-login');
    await page.waitForURL((u) => !u.pathname.includes('login'));
    await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
    await page.evaluate((id) => {
      sessionStorage.setItem('taxzilla_active_firm_id', id);
      sessionStorage.setItem('taxzilla_active_business_id', id);
      localStorage.setItem('taxzilla_active_firm_id', id);
    }, firm.id);
    const text = async () => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    // The post-login landing redirect can still be on its way: open the report again until it stays put.
    const open = (route) => expect(async () => {
      await page.goto(route);
      await page.waitForTimeout(1500);
      expect(new URL(page.url()).pathname).toBe(route);
    }).toPass({ timeout: 30_000 });

    await open('/reports/gstr-3b');
    await expect(page.getByText('Outward taxable supplies (other than zero rated', { exact: false })).toBeVisible({ timeout: 20_000 });
    await expect.poll(async () => (await text()).includes(firm.name)).toBe(true);
    // The return is filed in whole rupees. Net of the credit note: taxable 28,495.50 - 1,000; CGST/SGST 1,664.60 - 90.
    await expect.poll(text, { timeout: 20_000 }).toContain('Outward taxable supplies (other than zero rated, nil rated and exempted) 27,496 1,800 1,575 1,575 0');
    // ITC: the bill 1,080 each less the debit note 108 each, plus the rent's 90 each = the ledger's Input CGST / SGST (1,062).
    expect(await text()).toContain('(5) All other ITC (purchases and expenses) 0 1,062 1,062 0');
    expect(await text()).toContain('(1) As per rules 38, 42 & 43 of CGST Rules and section 17(5) 0 0 0 0');
    expect(await text()).toContain('(C) Net ITC Available (A) - (B) 0 1,062 1,062 0');
    expect(await text()).toMatch(/OUTPUT TAX LIABILITY ₹ 4,949/);
    expect(await text()).toMatch(/ELIGIBLE ITC \(CREDIT\) ₹ 2,124/);

    await open('/reports/sale-summary-by-hsn');
    await expect.poll(text, { timeout: 20_000 }).toContain('TOTAL TAXABLE VALUE ₹ 28,495.50');
    const hsn = await text();
    expect(hsn).toContain('TOTAL SALE QUANTITY 29');
    expect(hsn).toContain('7214 ₹ 28,320.00 ₹ 24,000.00 ₹ 1,800.00 ₹ 1,260.00 ₹ 1,260.00 ₹ 0.00');
    expect(hsn).toContain('8471 ₹ 5,304.70 ₹ 4,495.50 ₹ 0.00 ₹ 404.60 ₹ 404.60 ₹ 0.00');
    expect(problems, 'no console errors or warnings on the report pages').toEqual([]);
  });

  // ---------------------------------------------------------------- a PDF for every document
  await test.step('PDF of every document', async () => {
    const url = (kind, id) => ({
      'sale-invoice': `/sales/invoices/${id}/pdf`,
      'purchase-bill': `/purchases/bills/${id}/pdf`,
      'purchase-return': `/purchases/returns/${id}/pdf`,
    }[kind] || `/api/documents/${kind}/${id}/pdf`);
    // quotation, order, challan, 5 invoices, 4 receipts, credit note, bill, debit note, payment-out
    expect(docs.length).toBe(16);
    for (const [kind, id] of docs) {
      const r = await ctx.fetch(url(kind, id), { headers });
      expect(r.status(), `${kind} PDF`).toBe(200);
      const body = await r.body();
      expect(body.subarray(0, 5).toString(), `${kind} is a PDF`).toBe('%PDF-');
      expect(body.length, `${kind} PDF has content`).toBeGreaterThan(5000);
    }
  });

  await ctx.dispose();
});
