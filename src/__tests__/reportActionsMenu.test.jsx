// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const FIRM = { id: 'f0000000-0000-4000-8000-000000000001', name: 'Alpha Traders', gstin: '33AABCA1234F1Z5' };
const auth = vi.hoisted(() => ({ current: null }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => auth.current }));

const printed = vi.hoisted(() => ({ docs: [], resolve: null }));
const rowPrints = vi.hoisted(() => []);
vi.mock('../documents/documentService', async (importOriginal) => ({
  ...(await importOriginal()),
  printReport: vi.fn((doc) => {
    printed.docs.push(doc);
    return new Promise((r) => { printed.resolve = r; });
  }),
  downloadReportPdf: vi.fn(async (doc) => ({ fileName: `${doc.fileBase}.pdf` })),
  printDocument: vi.fn(async (data, type) => rowPrints.push({ data, type })),
  downloadDocumentPdf: vi.fn(async () => ({ ok: true, fileName: 'x.pdf' })),
}));
vi.mock('../components/common/ReportDocumentShareModal', () => ({
  default: ({ row, onClose }) => (
    <div data-testid="row-share-modal">
      Share {row.refNo}
      <button type="button" onClick={onClose}>close</button>
    </div>
  ),
}));

const api = (await import('../services/api')).default;
const { ReportAccessOverrideContext } = await import('../features/reports/ReportAccessContext');
const { ReportActionsProvider, useReportActions } = await import('../features/reports/actions/ReportActionsContext');
const { default: ReportActionMenu } = await import('../features/reports/actions/ReportActionMenu');
const { default: ReportRowActions, rowDocument } = await import('../features/reports/actions/ReportRowActions');
const { ReportTopBarFilters } = await import('../components/common/CommonReportFilters');
const { downloadReportPdf } = await import('../documents/documentService');
const { getReport } = await import('../features/reports/reportCatalog');

const REPORT = getReport('day-book');
const SALE_ID = '5a1e0000-0000-4000-8000-000000000001';

const signedIn = (over = {}) => ({
  user: { id: 'u1', accountType: 'USER' },
  isOwner: false,
  isDeveloper: false,
  activeFirm: FIRM,
  hasMenuAccess: () => true,
  hasFirmPermission: () => true,
  ...over,
});

let container;
let root;
const handlers = { refresh: vi.fn(), excel: vi.fn(), legacyPrint: vi.fn() };

function Legacy({ rows = 120 }) {
  const actions = useReportActions();
  return (
    <div ref={actions.frameRef}>
      <ReportTopBarFilters
        period="This Month"
        fromDate="01/12/2026"
        toDate="31/12/2026"
        onRefresh={handlers.refresh}
        onExportExcel={handlers.excel}
        onPrint={handlers.legacyPrint}
      />
      <table>
        <thead><tr><th>#</th><th>Name</th><th>Amount</th><th>Actions</th></tr></thead>
        <tbody>
          {Array.from({ length: rows }, (_, i) => (
            <tr key={i}><td>{i + 1}</td><td>Party {i + 1}</td><td>₹ {i + 1}.00</td><td><button type="button">x</button></td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function render(ui, override = null) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <ReportAccessOverrideContext.Provider value={override}>{ui}</ReportAccessOverrideContext.Provider>
      </MemoryRouter>
    );
  });
}

const page = (override, rows) =>
  render(
    <ReportActionsProvider report={REPORT}>
      <ReportActionMenu report={REPORT} />
      <Legacy rows={rows} />
    </ReportActionsProvider>,
    override
  );

const menu = () => document.body.querySelector('[data-testid="report-action-menu"]');
const item = (id) => document.body.querySelector(`[data-testid="report-action-${id}"]`);
const click = async (el) => act(async () => { el.click(); });
const openMenu = () => click(container.querySelector('[data-testid="report-action-menu-button"]'));
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const setValue = async (el, value) => {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  await act(async () => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); });
};

beforeEach(() => {
  auth.current = signedIn();
  printed.docs.length = 0;
  rowPrints.length = 0;
  Object.values(handlers).forEach((h) => h.mockReset());
  vi.mocked(downloadReportPdf).mockClear();
});

afterEach(async () => {
  await act(async () => root?.unmount());
  container?.remove();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('report ⋮ action menu', () => {
  it('opens on click (in a portal, outside clipping containers) and closes on outside click and Escape', async () => {
    await page();
    expect(menu()).toBeNull();
    await openMenu();
    expect(menu()).not.toBeNull();
    expect(container.contains(menu())).toBe(false); // rendered on document.body
    expect(container.querySelector('[data-testid="report-action-menu-button"]').getAttribute('aria-expanded')).toBe('true');
    expect(['refresh', 'share', 'print', 'pdf', 'excel'].every((id) => item(id))).toBe(true);
    expect(item('excel').textContent).toContain('Excel (CSV)');

    await act(async () => { document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); });
    expect(menu()).toBeNull();

    await openMenu();
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(menu()).toBeNull();
  });

  it('Print prints the complete report through the print layout, with firm and filters', async () => {
    await page(null, 120);
    await openMenu();
    await click(item('print'));
    expect(menu()).toBeNull();
    expect(printed.docs).toHaveLength(1);
    const doc = printed.docs[0];
    expect(doc.title).toBe('Day Book');
    expect(doc.company).toEqual({ name: 'Alpha Traders', gstin: FIRM.gstin });
    expect(doc.filters).toContainEqual(['Period', 'This Month (01/12/2026 – 31/12/2026)']);
    expect(doc.sections[0].rows).toHaveLength(120);
    expect(doc.sections[0].columns.map((c) => c.label)).toEqual(['#', 'Name', 'Amount']); // no action column
    expect(doc.fileBase).toMatch(/^Day-Book-\d{4}-\d{2}-\d{2}$/);
    await act(async () => printed.resolve());
  });

  it("the filter bar's Print button uses the same full-report print, once per click burst", async () => {
    await page();
    const btn = container.querySelector('button[title="Print Report"]');
    await click(btn);
    await click(btn);
    expect(printed.docs).toHaveLength(1); // second click while the first print is open is ignored
    expect(handlers.legacyPrint).not.toHaveBeenCalled(); // window.print() of the app screen is no longer used
    await act(async () => printed.resolve());
    await click(btn);
    expect(printed.docs).toHaveLength(2);
    await act(async () => printed.resolve());
  });

  it('Download PDF, Excel and Refresh run their handlers and report the outcome', async () => {
    await page();
    await openMenu();
    await click(item('pdf'));
    await flush();
    expect(downloadReportPdf).toHaveBeenCalledTimes(1);
    expect(vi.mocked(downloadReportPdf).mock.calls[0][0].sections[0].rows).toHaveLength(120);
    expect(document.body.querySelector('[data-testid="report-action-notice"]').textContent).toMatch(/Day-Book-.*\.pdf downloaded/);

    await openMenu();
    await click(item('excel'));
    expect(handlers.excel).toHaveBeenCalledTimes(1);
    await openMenu();
    await click(item('refresh'));
    expect(handlers.refresh).toHaveBeenCalledTimes(1);
  });

  it('without reports.export, Print / PDF / Excel stay visible but disabled with the reason', async () => {
    auth.current = signedIn({ hasFirmPermission: (p) => p !== 'reports.export' });
    await page();
    await openMenu();
    for (const id of ['print', 'pdf', 'excel']) {
      expect(item(id).disabled).toBe(true);
      expect(item(id).textContent).toContain('do not have permission');
    }
    await click(item('print'));
    expect(printed.docs).toHaveLength(0);
  });

  it('Owner accounts see Share disabled with the reason; shared-report recipients get no Share at all', async () => {
    auth.current = signedIn({ isOwner: true });
    await page();
    await openMenu();
    expect(item('share').disabled).toBe(true);
    expect(item('share').textContent).toContain('Super Admin, Admin and User');
    await act(async () => root.unmount());
    container.remove();

    const onEvent = vi.fn();
    await page({ readOnly: true, canExport: false, firm: { name: 'Shared Firm', gstin: '' }, watermarkText: 'For CA Meera', onEvent, canViewReport: () => true });
    await openMenu();
    expect(item('share')).toBeNull();
    expect(item('print').disabled).toBe(true);
    expect(item('print').textContent).toContain('turned off');
  });

  it('portal printouts carry the shared firm and watermark, and the access log records them', async () => {
    const onEvent = vi.fn();
    await page({ readOnly: true, canExport: true, firm: { name: 'Shared Firm', gstin: '' }, watermarkText: 'For CA Meera', onEvent, canViewReport: () => true });
    await openMenu();
    await click(item('print'));
    expect(printed.docs[0].company.name).toBe('Shared Firm');
    expect(printed.docs[0].watermark).toBe('For CA Meera');
    expect(onEvent).toHaveBeenCalledWith('REPORT_PRINTED', 'print');
    await act(async () => printed.resolve());
  });

  it('Reports home: View opens the report page', async () => {
    await render(<ReportActionMenu report={REPORT} variant="home" />);
    await openMenu();
    expect(item('print')).toBeNull();
    expect(item('view')).not.toBeNull();
    await click(item('view'));
    expect(menu()).toBeNull();
  });
});

describe('Share report modal (Accountant & CA Access links)', () => {
  const share = (over = {}) => ({
    id: 'l1', recipientName: 'CA Meera', recipientEmail: 'meera@ca.in', status: 'ACTIVE', expiresAt: '2026-12-31T00:00:00Z',
    viewCount: 2, reportCount: 1, canManage: true, ...over,
  });
  let spies;

  beforeEach(() => {
    spies = {
      options: vi.spyOn(api.accountantAccess, 'options').mockResolvedValue({
        maxLinkDays: 365,
        firms: [{ id: FIRM.id, name: FIRM.name, gstin: FIRM.gstin, categories: ['transaction'], canExport: true }],
      }),
      listLinks: vi.spyOn(api.accountantAccess, 'listLinks').mockImplementation(async (p) =>
        p.reportKey ? { content: [share()] } : { content: [share(), share({ id: 'l2', recipientEmail: 'ravi@ca.in', recipientName: 'Ravi' })] }
      ),
      createLink: vi.spyOn(api.accountantAccess, 'createLink'),
      revokeLink: vi.spyOn(api.accountantAccess, 'revokeLink').mockResolvedValue({}),
      getLink: vi.spyOn(api.accountantAccess, 'getLink').mockResolvedValue({ dataPreparing: false, snapshot: { status: 'READY', rowCount: 4, firmCount: 1 } }),
    };
  });

  const openShare = async () => {
    await page();
    await openMenu();
    await click(item('share'));
    await flush();
    return document.body.querySelector('[data-testid="share-report-modal"]');
  };

  it('shows the report, view-only permission, earlier recipients and existing shares', async () => {
    const modal = await openShare();
    expect(modal).not.toBeNull();
    expect(modal.textContent).toContain('Day Book');
    expect(modal.textContent).toContain(REPORT.description);
    const radio = modal.querySelector('input[name="share-report-permission"]');
    expect(radio.checked).toBe(true);
    expect(modal.querySelectorAll('input[name="share-report-permission"]')).toHaveLength(1); // View only is the only permission
    expect(modal.textContent).toContain('cannot add, edit or delete');
    expect(spies.listLinks).toHaveBeenCalledWith(expect.objectContaining({ scope: 'mine', reportKey: 'day-book', firmId: FIRM.id }));
    expect(modal.textContent).toContain('CA Meera');
    expect(modal.querySelector('#share-report-previous').options).toHaveLength(3);
  });

  it('validates, shares this report from the active firm once, and shows the link and status', async () => {
    let finish;
    spies.createLink.mockImplementation(() => new Promise((r) => { finish = r; }));
    const modal = await openShare();
    const submit = modal.querySelector('button[type="submit"]');
    await click(submit);
    expect(modal.textContent).toContain('Enter the recipient’s name.');
    expect(spies.createLink).not.toHaveBeenCalled();

    await setValue(modal.querySelector('#share-report-previous'), 'ravi@ca.in');
    expect(modal.querySelector('#share-report-email').value).toBe('ravi@ca.in');
    expect(modal.querySelector('#share-report-name').value).toBe('Ravi');
    await setValue(modal.querySelector('#share-report-message'), 'Q3 review');
    await click(submit);
    await click(submit); // double click while the request runs
    expect(spies.createLink).toHaveBeenCalledTimes(1);
    const payload = spies.createLink.mock.calls[0][0];
    expect(payload).toMatchObject({
      recipientName: 'Ravi', recipientEmail: 'ravi@ca.in', description: 'Q3 review',
      firmIds: [FIRM.id], reports: [{ categoryKey: 'transaction', reportKey: 'day-book' }],
    });
    expect(payload.validityDays).toBeGreaterThanOrEqual(29);
    expect(payload.validityDays).toBeLessThanOrEqual(31);

    await act(async () => finish({
      url: '/shared/reports#t=abc',
      link: { dataPreparing: false, snapshot: { status: 'READY', rowCount: 4, firmCount: 1 }, summary: { id: 'l3', recipientName: 'Ravi', recipientEmail: 'ravi@ca.in', expiresAt: '2026-12-31T00:00:00Z' } },
    }));
    await flush();
    const success = document.body.querySelector('[data-testid="share-report-success"]');
    expect(success.textContent).toContain('Shared with Ravi');
    expect(document.body.querySelector('#share-report-url').value).toContain('/shared/reports#t=abc');
    expect(document.body.querySelector('[data-testid="share-data-ready"]')).not.toBeNull();
  });

  it('shows the server reason when a share is refused (e.g. an identical open share)', async () => {
    spies.createLink.mockRejectedValue(Object.assign(new Error('These reports are already shared with meera@ca.in until 2026-12-31.'), { status: 409 }));
    const modal = await openShare();
    await setValue(modal.querySelector('#share-report-name'), 'CA Meera');
    await setValue(modal.querySelector('#share-report-email'), 'meera@ca.in');
    await click(modal.querySelector('button[type="submit"]'));
    await flush();
    expect(modal.querySelector('[role="alert"]').textContent).toContain('already shared');
  });

  it('revokes access after confirmation', async () => {
    const modal = await openShare();
    const revoke = Array.from(modal.querySelectorAll('button')).find((b) => b.textContent === 'Revoke');
    await click(revoke);
    expect(modal.querySelector('[role="alertdialog"]').textContent).toContain('The link stops working immediately');
    expect(spies.revokeLink).not.toHaveBeenCalled();
    await click(Array.from(modal.querySelectorAll('button')).find((b) => b.textContent.includes('Revoke access')));
    await flush();
    expect(spies.revokeLink).toHaveBeenCalledWith('l1', 'Revoked from Day Book');
  });

  it('explains when the report cannot be shared from the active firm', async () => {
    spies.options.mockResolvedValue({ maxLinkDays: 365, firms: [{ id: FIRM.id, name: FIRM.name, categories: ['gst'] }] });
    const modal = await openShare();
    expect(modal.textContent).toContain('are not shareable for your account');
    expect(modal.querySelector('button[type="submit"]').disabled).toBe(true);
  });
});

describe('transaction row actions', () => {
  it('prints only saved documents that can be loaded with their items', () => {
    expect(rowDocument({ id: SALE_ID, type: 'Sale' })).toMatchObject({ backendType: 'SALE_INVOICE', printable: true, printType: 'sale' });
    expect(rowDocument({ id: SALE_ID, type: 'Purchase Bill' }).printType).toBe('purchase');
    expect(rowDocument({ id: 'sale-1', type: 'Sale' }).printable).toBe(false);
    expect(rowDocument({ id: SALE_ID, type: 'Expense' })).toMatchObject({ printable: true, printType: 'expense', voucher: true });
    expect(rowDocument({ id: SALE_ID, type: 'Payment In' }).printType).toBe('pay');
    expect(rowDocument({ id: 'local', type: 'Expense' }).printable).toBe(false);
    expect(rowDocument({ id: SALE_ID, type: 'Opening Stock' }).printable).toBe(false);
  });

  it('Print loads the full document; ⋮ offers Print / Share / Download PDF and no edit or delete', async () => {
    await render(
      <ReportActionsProvider report={REPORT}>
        <ReportRowActions row={{ id: SALE_ID, type: 'Sale', refNo: 'INV-7' }} />
      </ReportActionsProvider>
    );
    await click(container.querySelector('button[aria-label="Print Sale #INV-7"]'));
    expect(rowPrints).toEqual([{ data: expect.objectContaining({ id: SALE_ID, backendType: 'SALE_INVOICE' }), type: 'sale' }]);

    await click(container.querySelector('button[aria-label="More actions for Sale #INV-7"]'));
    const rowMenu = document.body.querySelector('[data-testid="report-row-menu"]');
    expect(Array.from(rowMenu.querySelectorAll('[role="menuitem"]')).map((b) => b.textContent)).toEqual([
      'Print', 'Share (WhatsApp / Email)', 'Download PDF',
    ]);
    expect(rowMenu.textContent).not.toMatch(/Delete|Edit/);
    await click(rowMenu.querySelectorAll('[role="menuitem"]')[1]);
    expect(document.body.querySelector('[data-testid="row-share-modal"]').textContent).toContain('INV-7');
  });

  it('recipients of shared reports get Print only (when downloads are allowed) and nothing else', async () => {
    await render(<ReportRowActions row={{ id: SALE_ID, type: 'Sale', refNo: 'INV-7' }} />, { readOnly: true, canExport: true });
    expect(container.querySelectorAll('button')).toHaveLength(1);
    expect(container.querySelector('button').getAttribute('aria-label')).toBe('Print Sale #INV-7');
    await act(async () => root.unmount());
    container.remove();
    await render(<ReportRowActions row={{ id: SALE_ID, type: 'Sale', refNo: 'INV-7' }} />, { readOnly: true, canExport: false });
    expect(container.querySelectorAll('button')).toHaveLength(0);
    await act(async () => root.unmount());
    container.remove();
    await render(<ReportRowActions row={{ id: SALE_ID, type: 'Expense', refNo: 'EXP-1' }} />, { readOnly: true, canExport: true });
    expect(container.querySelectorAll('button')).toHaveLength(0);
  });
});
