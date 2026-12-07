// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  documentHasRows,
  extractDocumentFromDom,
  extractTable,
  fromColumnDocument,
  reportFileBase,
} from '../features/reports/actions/reportDocument';
import { createReportPdf, isWideReport, printReport, quickReport, resolveReport } from '../documents/documentService';
import { printCss } from '../documents/documentLayout';
import { resolveReportActionPermissions } from '../features/reports/actions/reportPermissions';

const mount = (html) => {
  const el = document.createElement('div');
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
};

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

const rowsHtml = (n) =>
  Array.from({ length: n }, (_, i) => `<tr><td>${i + 1}</td><td>Party ${i + 1}</td><td class="text-right">₹ ${(i + 1) * 100}.00</td><td><button>Print</button><button><svg></svg></button></td></tr>`).join('');

describe('report document extraction (every legacy report page)', () => {
  it('reads all rows, drops the action column and button/icon/screen-reader text, keeps totals', () => {
    const root = mount(`
      <table>
        <thead><tr><th># <button>sort</button></th><th>PARTY <span class="sr-only">filter</span></th><th class="text-right">AMOUNT</th><th>ACTIONS</th></tr></thead>
        <tbody>${rowsHtml(250)}</tbody>
        <tfoot><tr><td colspan="2">Total</td><td class="text-right">₹ 3,137,500.00</td><td></td></tr></tfoot>
      </table>`);
    const section = extractTable(root.querySelector('table'));
    expect(section.columns.map((c) => c.label)).toEqual(['#', 'PARTY', 'AMOUNT']);
    expect(section.columns[2].align).toBe('right');
    expect(section.rows).toHaveLength(250);
    expect(section.rows[249].map((c) => c.text)).toEqual(['250', 'Party 250', '₹ 25000.00']);
    expect(section.footRows).toHaveLength(1);
    expect(section.footRows[0][0]).toMatchObject({ text: 'Total', colSpan: 2, bold: true });
    expect(section.footRows[0][1].text).toBe('₹ 3,137,500.00');
  });

  it('labels grouped headers, keeps group heading rows and reads form values', () => {
    const root = mount(`
      <table>
        <thead>
          <tr><th rowspan="2">Item</th><th colspan="2">Tax</th></tr>
          <tr><th>CGST</th><th>SGST</th></tr>
        </thead>
        <tbody>
          <tr><td colspan="3">Assets</td></tr>
          <tr><td><input value="Steel rod" /></td><td>9%</td><td><select><option>Exempt</option><option selected>9%</option></select></td></tr>
        </tbody>
      </table>`);
    root.querySelector('select').value = '9%';
    const section = extractTable(root.querySelector('table'));
    expect(section.columns.map((c) => c.label)).toEqual(['Item', 'Tax – CGST', 'Tax – SGST']);
    expect(section.rows[0]).toEqual([expect.objectContaining({ text: 'Assets', colSpan: 3 })]);
    expect(section.rows[1].map((c) => c.text)).toEqual(['Steel rod', '9%', '9%']);
  });

  it('treats a full-width "no data" row as the empty message', () => {
    const root = mount(`<table><thead><tr><th>Date</th><th>Amount</th></tr></thead>
      <tbody><tr><td colspan="2">No transactions found for the selected filters</td></tr></tbody></table>`);
    const section = extractTable(root.querySelector('table'));
    expect(section.rows).toHaveLength(0);
    expect(section.emptyMessage).toBe('No transactions found for the selected filters');
    expect(documentHasRows({ sections: [section] })).toBe(false);
  });

  it('skips dialogs and excluded parts, and reads summary blocks in both layouts', () => {
    const root = mount(`
      <div data-report-summary>
        <div><div>Total Cash-In (Inflows)</div><div><span>₹ 1,200.00</span><svg></svg></div></div>
        <div><div>Total Cash-Out</div><div>₹ 200.00</div></div>
      </div>
      <div data-report-summary><span>Total Money-In: ₹ 500.00</span><div>Heading only</div></div>
      <table><thead><tr><th>A</th></tr></thead><tbody><tr><td>kept</td></tr></tbody></table>
      <div role="dialog"><table><thead><tr><th>B</th></tr></thead><tbody><tr><td>modal</td></tr></tbody></table></div>
      <div data-print-exclude><table><thead><tr><th>C</th></tr></thead><tbody><tr><td>popup</td></tr></tbody></table></div>`);
    const doc = extractDocumentFromDom(root);
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0].rows[0][0].text).toBe('kept');
    expect(doc.summary).toEqual([
      { label: 'Total Cash-In (Inflows)', value: '₹ 1,200.00' },
      { label: 'Total Cash-Out', value: '₹ 200.00' },
      { label: 'Total Money-In', value: '₹ 500.00' },
    ]);
  });

  it('converts the column document of rebuilt reports, totals included', () => {
    const doc = fromColumnDocument({
      meta: [['Firm', 'Alpha'], ['Period', 'This Month']],
      summary: [{ label: 'Invoices', value: '2' }],
      columns: [{ key: 'no', label: 'Invoice' }, { key: 'amt', label: 'Amount', type: 'money' }, { key: 'x', label: 'Hidden', export: false }],
      rows: [{ no: 'INV-1', amt: 100 }, { no: 'INV-2', amt: 50.5 }],
      totals: { amt: 150.5 },
    });
    expect(doc.filters).toEqual([['Period', 'This Month']]);
    expect(doc.sections[0].columns).toEqual([{ label: 'Invoice', align: 'left' }, { label: 'Amount', align: 'right' }]);
    expect(doc.sections[0].rows).toHaveLength(2);
    expect(doc.sections[0].footRows[0][0].text).toBe('Total');
  });

  it('names files <Report-Title>-<yyyy-mm-dd>', () => {
    const d = new Date(2026, 11, 1);
    expect(reportFileBase('Sale Invoices', d)).toBe('Sale-Invoices-2026-12-01');
    expect(reportFileBase('GSTR-1 · Outward Supplies', d)).toBe('GSTR-1-Outward-Supplies-2026-12-01');
    expect(reportFileBase('Profit & Loss Statement', d)).toBe('Profit-and-Loss-Statement-2026-12-01');
  });
});

const sampleDoc = (rows = 3, cols = 4) => ({
  title: 'Day Book',
  description: 'All transactions of a day.',
  company: { name: 'Alpha <Traders>', gstin: '33AABCA1234F1Z5' },
  filters: [['Period', 'This Month (01/12/2026 – 31/12/2026)'], ['Firm', '']],
  summary: [{ label: 'Total Money-In', value: '₹ 1,000.00' }],
  sections: [{
    heading: 'Transactions',
    columns: Array.from({ length: cols }, (_, i) => ({ label: `Col ${i + 1}`, align: i === cols - 1 ? 'right' : 'left' })),
    rows: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => ({ text: `r${r + 1}c${c + 1}` }))),
    footRows: [[{ text: 'Total', colSpan: cols - 1 }, { text: '₹ 1,000.00' }]],
  }],
  generatedAt: new Date(2026, 11, 1, 10, 30),
  fileBase: 'Day-Book-2026-12-01',
});

const html = (doc) => quickReport(doc).pages.join('');

describe('report pages', () => {
  it('carry every row, the firm, filters and summary, and no app controls', () => {
    const out = html(sampleDoc(400));
    expect((out.match(/<tr>/g) || []).length).toBe(401); // header + 400 rows
    expect(out).toContain('r400c4');
    expect(out).toContain('class="sum"');
    expect(out).toContain('Alpha &lt;Traders&gt;');
    expect(out).toContain('33AABCA1234F1Z5');
    expect(out).toContain('This Month (01/12/2026 – 31/12/2026)');
    expect(out).not.toContain('<b>Firm:</b>'); // empty filters are left out
    expect(out).toContain('Total Money-In');
    expect(out).not.toMatch(/<button|<nav|<aside/);
    expect(printCss(quickReport(sampleDoc()))).toContain('210mm 297mm');
  });

  it('wide reports are printed in landscape; an empty report says so', () => {
    const wide = sampleDoc(0, 9);
    expect(isWideReport(wide)).toBe(true);
    expect(quickReport(wide).width).toBe(297);
    expect(html(wide)).toContain('No records for the selected filters.');
  });

  it('escape report text', () => {
    const doc = sampleDoc(1);
    doc.sections[0].rows[0][0].text = '<img src=x onerror=alert(1)>';
    expect(html(doc)).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });

  it("a shared report shows the sharing firm only, with no firm's settings", () => {
    const doc = { ...sampleDoc(1), foreignFirm: true, company: { name: 'Shared Firm', gstin: '' } };
    const { model, config } = resolveReport(doc);
    expect(model.company).toMatchObject({ name: 'Shared Firm', gstin: '', address: '', phone: '', logo: '' });
    expect(config.termsText).toBe('');
  });

  it('are printed from a frame of their own (not the app page)', async () => {
    const appPrint = vi.spyOn(window, 'print').mockImplementation(() => {});
    const framePrint = vi.fn();
    const observer = new MutationObserver(() => {
      const frame = document.getElementById('taxzilla-print-frame');
      if (frame?.contentWindow) frame.contentWindow.print = framePrint;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    await printReport(sampleDoc(5));
    observer.disconnect();
    expect(framePrint).toHaveBeenCalledTimes(1);
    expect(appPrint).not.toHaveBeenCalled();
    expect(document.getElementById('taxzilla-print-frame').contentDocument.body.textContent).toContain('r5c4');
  });

  it('the PDF file is named after the report', async () => {
    const { fileName, blob } = await createReportPdf(sampleDoc(2));
    expect(fileName).toBe('Day-Book-2026-12-01.pdf');
    expect((await blob.text()).slice(0, 5)).toBe('%PDF-');
  });
});

describe('report action permissions', () => {
  const base = { canExport: true, canViewReport: () => true, reportId: 'day-book' };
  const user = (over = {}) => ({ isOwner: false, isDeveloper: false, hasMenuAccess: () => true, ...over });

  it('Super Admin / Admin / User with Accountant & CA Access may share; export follows reports.export', () => {
    const p = resolveReportActionPermissions({ ...base, auth: user() });
    expect(p).toMatchObject({ canShare: true, canExport: true, readOnly: false });
    const noExport = resolveReportActionPermissions({ ...base, canExport: false, auth: user() });
    expect(noExport.canExport).toBe(false);
    expect(noExport.exportReason).toContain('permission');
  });

  it('Owner and Developer cannot share firm reports; users without the menu are told why', () => {
    expect(resolveReportActionPermissions({ ...base, auth: user({ isOwner: true }) }).shareReason).toContain('Super Admin, Admin and User');
    expect(resolveReportActionPermissions({ ...base, auth: user({ isDeveloper: true }) }).canShare).toBe(false);
    const noMenu = resolveReportActionPermissions({ ...base, auth: user({ hasMenuAccess: (k) => k !== 'utilities.accountant-access' }) });
    expect(noMenu.canShare).toBe(false);
    expect(noMenu.shareReason).toContain('Accountant & CA Access');
    const noReport = resolveReportActionPermissions({ ...base, canViewReport: () => false, auth: user() });
    expect(noReport.canShare).toBe(false);
  });

  it('shared-report recipients stay view-only: no Share, downloads only when the firm allows them', () => {
    const portal = resolveReportActionPermissions({ ...base, auth: user(), override: { readOnly: true, canExport: false } });
    expect(portal).toMatchObject({ readOnly: true, canShare: false, canExport: false });
    expect(portal.exportReason).toContain('turned off');
    expect(resolveReportActionPermissions({ ...base, auth: user(), override: { readOnly: true, canExport: true } }).canExport).toBe(true);
  });
});
